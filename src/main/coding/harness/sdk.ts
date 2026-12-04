import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { app, utilityProcess } from 'electron';
import type { CodingCatalog } from '../../../shared/coding_types';
import { TELEMETRY_OPT_OUTS } from '../../agent/execution/optouts';
import { requireUnrestrictedNetwork } from '../../privacy/state';
import type { FromHost, HostCheck, HostRun, ToHost } from '../host/protocol';
import type { CodingHarness, HarnessContext, HarnessOptions } from './types';

// Runs a coding agent plugin in a utility process of its own, one process per turn:
// Stop ends the turn by ending the process.
export class SdkHarness implements CodingHarness {
	constructor(private readonly options: HarnessOptions) {}

	async run(input: string, context: HarnessContext): Promise<string> {
		const sdk = this.options.sdk;
		if (!sdk) throw new Error(`${this.options.name} has no SDK.`);
		context.signal.throwIfAborted();
		const model = sdk.setup === 'model' ? sdk.model(context.settings) : undefined;
		const apiKey = sdk.setup === 'key' ? this.options.getApiKey() : undefined;
		if (sdk.setup === 'key' && !apiKey)
			throw new Error(`Save an API key for ${this.options.name} in Settings > Coding.`);
		try {
			return await this.host(
				context.cwd,
				{
					type: 'run',
					entry: sdk.entry,
					cwd: context.cwd,
					input,
					home: this.options.directory,
					...(context.nativeSessionId ? { sessionId: context.nativeSessionId } : {}),
					readOnly: context.settings.toolMode === 'read-only',
					thinking: context.settings.thinkingLevel,
					...(model ? { model } : {}),
					...(apiKey ? { apiKey } : {}),
					env: {},
				},
				context
			);
		} catch (error) {
			if (context.signal.aborted) throw new Error(`${this.options.name} run cancelled.`, { cause: error });
			throw error;
		}
	}

	async listModels(): Promise<CodingCatalog> {
		const sdk = this.options.sdk;
		if (sdk?.setup === 'model') return sdk.catalog();
		const managed = sdk !== undefined && sdk.setup === undefined;
		if (managed) {
			await mkdir(this.options.directory, { recursive: true });
			await this.host(this.options.directory, { type: 'check', entry: sdk.entry, cwd: this.options.directory });
		}
		return {
			providers: [
				{
					id: this.options.provider.id,
					name: this.options.provider.name,
					authentication: 'api-key',
					configured: managed || Boolean(this.options.getApiKey()),
					...(managed ? { managed } : {}),
					models: [],
				},
			],
		};
	}

	private async host(cwd: string, message: HostRun | HostCheck, context?: HarnessContext): Promise<string> {
		requireUnrestrictedNetwork();
		const child = utilityProcess.fork(path.resolve(app.getAppPath(), 'out/main/coder.js'), [], {
			serviceName: `Kucedr ${this.options.name}`,
			cwd,
			env: { ...(await this.options.environment()), ...TELEMETRY_OPT_OUTS },
		});
		const post = (next: ToHost): void => void child.postMessage(next);
		let stopTimer: NodeJS.Timeout | undefined;
		const abort = (): void => {
			post({ type: 'abort' });
			stopTimer = setTimeout(() => child.kill(), 3000);
		};
		context?.signal.addEventListener('abort', abort, { once: true });
		try {
			return await new Promise<string>((resolve, reject) => {
				child.on('exit', (code) => reject(new Error(`${this.options.name} stopped (${code}).`)));
				child.on('message', (reply: FromHost) => {
					if (reply.type === 'done') resolve(reply.output);
					else if (reply.type === 'error') reject(new Error(reply.message));
					else if (!context) return;
					else if (reply.type === 'event') context.emit(reply.event);
					else if (reply.type === 'session') void context.saveSession(reply.id);
					else if (reply.type === 'approve')
						void context
							.approve({ toolName: reply.toolName, input: reply.input })
							.then(
								(response) => response.approved,
								() => false
							)
							.then((approved) => post({ type: 'approval', requestId: reply.requestId, approved }));
				});
				post(message);
			});
		} finally {
			context?.signal.removeEventListener('abort', abort);
			clearTimeout(stopTimer);
			child.kill();
		}
	}
}
