import path from 'node:path';
import { app, utilityProcess } from 'electron';
import type { CodingCatalog } from '../../../shared/coding_types';
import { TELEMETRY_OPT_OUTS } from '../../agent/execution/optouts';
import { requireUnrestrictedNetwork } from '../../privacy/state';
import type { FromHost, ToHost } from '../host/protocol';
import type { CodingHarness, HarnessContext, HarnessOptions } from './types';

// Runs a coding agent through its SDK in a utility process of its own, one process per turn:
// Stop ends the turn by ending the process.
export class SdkHarness implements CodingHarness {
	constructor(private readonly options: HarnessOptions) {}

	async run(input: string, context: HarnessContext): Promise<string> {
		const sdk = this.options.sdk;
		if (!sdk) throw new Error(`${this.options.name} has no SDK.`);
		context.signal.throwIfAborted();
		requireUnrestrictedNetwork();
		const model = sdk.setup === 'model' ? sdk.model(context.settings) : undefined;
		const apiKey = sdk.setup === 'key' ? this.options.getApiKey() : undefined;
		if (sdk.setup === 'key' && !apiKey)
			throw new Error(`Save an API key for ${this.options.name} in Settings > Coding.`);
		const child = utilityProcess.fork(path.resolve(app.getAppPath(), 'out/main/coder.js'), [], {
			serviceName: `Kucedr ${this.options.name}`,
			cwd: context.cwd,
			env: { ...(await this.options.environment()), ...TELEMETRY_OPT_OUTS },
		});
		const post = (message: ToHost): void => void child.postMessage(message);
		let stopTimer: NodeJS.Timeout | undefined;
		const abort = (): void => {
			post({ type: 'abort' });
			stopTimer = setTimeout(() => child.kill(), 3000);
		};
		context.signal.addEventListener('abort', abort, { once: true });
		try {
			return await new Promise<string>((resolve, reject) => {
				child.on('exit', (code) => reject(new Error(`${this.options.name} stopped (${code}).`)));
				child.on('message', (message: FromHost) => {
					if (message.type === 'event') context.emit(message.event);
					else if (message.type === 'session') void context.saveSession(message.id);
					else if (message.type === 'done') resolve(message.output);
					else if (message.type === 'error') reject(new Error(message.message));
					else if (message.type === 'approve')
						void context
							.approve({ toolName: message.toolName, input: message.input })
							.then(
								(response) => response.approved,
								() => false
							)
							.then((approved) => post({ type: 'approval', requestId: message.requestId, approved }));
				});
				post({
					type: 'run',
					sdk: sdk.id,
					cwd: context.cwd,
					input,
					home: this.options.directory,
					...(context.nativeSessionId ? { sessionId: context.nativeSessionId } : {}),
					readOnly: context.settings.toolMode === 'read-only',
					thinking: context.settings.thinkingLevel,
					...(model ? { model } : {}),
					...(apiKey ? { apiKey } : {}),
					env: {},
				});
			});
		} catch (error) {
			if (context.signal.aborted) throw new Error(`${this.options.name} run cancelled.`, { cause: error });
			throw error;
		} finally {
			context.signal.removeEventListener('abort', abort);
			clearTimeout(stopTimer);
			child.kill();
		}
	}

	async listModels(): Promise<CodingCatalog> {
		const sdk = this.options.sdk;
		if (sdk?.setup === 'model') return sdk.catalog();
		return {
			providers: [
				{
					id: this.options.provider.id,
					name: this.options.provider.name,
					authentication: 'api-key',
					configured: Boolean(this.options.getApiKey()),
					models: [],
				},
			],
		};
	}
}
