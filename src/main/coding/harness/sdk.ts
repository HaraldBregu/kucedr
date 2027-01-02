import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { utilityProcess } from 'electron';
import type { CodingAuthEvent, CodingCatalog, CodingCommand } from '../../../shared/coding_types';
import { TELEMETRY_OPT_OUTS } from '../../agent/execution/optouts';
import { requireUnrestrictedNetwork } from '../../privacy/state';
import type { AgentCatalog, AgentLogin, FromHost, HostCall, HostChild, HostRun } from '../host/protocol';
import type { CodingHarness, HarnessContext, HarnessOptions } from './types';
import { killTree } from './tree';
import { stores } from '../stores';
import { workerPath } from '../../shared/worker_path';
import { phrase, spoken } from '../../phrase';

interface Listener {
	readonly signal?: AbortSignal;
	readonly context?: HarnessContext;
	readonly auth?: (event: CodingAuthEvent) => void;
	readonly ask?: (event: Extract<CodingAuthEvent, { type: 'prompt' }>) => Promise<string>;
}

// Runs a coding agent plugin in a process of its own, one process per turn or call: Stop ends the turn by ending the process
// and every process it started.
export class SdkHarness implements CodingHarness {
	constructor(private readonly options: HarnessOptions) {}

	async run(input: string, context: HarnessContext): Promise<string> {
		context.signal.throwIfAborted();
		try {
			return (await this.host(context.held?.attach ? undefined : this.turn(input, context), { signal: context.signal, context })) as string;
		} catch (error) {
			if (context.signal.aborted) throw new Error(phrase('harnessCancelled', { name: this.options.name }), { cause: error });
			throw error;
		}
	}

	private turn(input: string, context: HarnessContext): HostRun {
		const sdk = this.options.sdk;
		if (!sdk) throw new Error(`${this.options.name} has no SDK.`);
		const model = sdk.setup === 'model' ? sdk.model(context.settings) : undefined;
		const apiKey = sdk.setup === 'model' ? undefined : this.options.getApiKey();
		if (sdk.setup === 'key' && !apiKey)
			throw new Error(phrase('harnessSaveKey', { name: this.options.name }));
		return {
			type: 'run',
			entry: sdk.entry,
			cwd: context.cwd,
			input,
			...(context.files?.length ? { files: context.files } : {}),
			home: this.options.directory,
			...(context.nativeSessionId ? { sessionId: context.nativeSessionId } : {}),
			readOnly: context.settings.toolMode === 'read-only',
			fullAccess: context.settings.toolMode === 'auto',
			thinking: context.settings.thinkingLevel,
			...(context.settings.modelId ? { modelId: context.settings.modelId } : {}),
			...(context.defaultModel ? { defaultModel: true } : {}),
			...(model ? { model } : {}),
			...(apiKey ? { apiKey } : {}),
			skills: context.skills,
			...(context.system ? { system: context.system } : {}),
			...(context.tools ? { tools: context.tools } : {}),
			...context.modes,
			env: {},
			hidden: stores(this.options.directory),
			...(context.excluded?.length ? { excluded: context.excluded } : {}),
		};
	}

	async listModels(terminal = false): Promise<CodingCatalog> {
		const sdk = this.options.sdk;
		if (sdk?.setup === 'model') return sdk.catalog();
		const apiKey = this.options.getApiKey();
		const managed = sdk !== undefined && sdk.setup === undefined;
		const catalog =
			managed || (sdk?.setup === 'key' && apiKey)
				? ((await this.call('catalog', {}, { terminal })) as AgentCatalog | undefined)
				: undefined;
		const oauth = this.options.provider.authentication === 'oauth2';
		return {
			providers: [
				{
					id: this.options.provider.id,
					name: this.options.provider.name,
					authentication: oauth ? 'oauth' : 'api-key',
					configured: catalog ? Boolean(catalog.account || catalog.managed || apiKey) : managed || Boolean(apiKey),
					...(catalog?.managed
						? { managed: true }
						: catalog
							? {
									authType: apiKey ? 'api_key' : catalog.account === 'oauth' ? 'oauth' : 'api_key',
									authSource: this.options.directory,
									...(catalog.accounts ? { accounts: catalog.accounts } : {}),
								}
							: managed
								? { managed }
								: {}),
					models: catalog ? [...catalog.models] : [],
				},
			],
		};
	}

	async listCommands(): Promise<CodingCommand[]> {
		return ((await this.call('commands')) as CodingCommand[] | undefined) ?? [];
	}

	async connect(
		signal: AbortSignal,
		emit: (event: CodingAuthEvent) => void,
		ask: (event: Extract<CodingAuthEvent, { type: 'prompt' }>) => Promise<string>
	): Promise<AgentLogin> {
		return (await this.call('login', { signal, auth: emit, ask })) as AgentLogin;
	}

	async disconnect(account?: string): Promise<void> {
		await this.call('logout', {}, account ? { account } : {});
	}

	async deleteSession(id: string): Promise<void> {
		await this.call('deleteSession', {}, { sessionId: id });
	}

	private async call(
		method: HostCall['method'],
		listener: Listener = {},
		target: Pick<HostCall, 'sessionId' | 'account' | 'terminal'> = {}
	): Promise<unknown> {
		const sdk = this.options.sdk;
		if (!sdk) throw new Error(`${this.options.name} has no SDK.`);
		const apiKey = this.options.getApiKey();
		return this.host(
			{
				type: 'call',
				entry: sdk.entry,
				method,
				home: this.options.directory,
				...(apiKey ? { apiKey } : {}),
				...target,
			},
			listener
		);
	}

	// A turn that goes on when the app closes runs in the agents daemon, or in the app when that is not available.
	private async child(cwd: string, held?: HarnessContext['held']): Promise<HostChild> {
		const { daemon, environment, name } = this.options;
		if (daemon && held?.attach) return daemon.turn(held.id);
		const env = { ...(await environment()), ...TELEMETRY_OPT_OUTS };
		if (held && (await daemon?.connect().catch((error: unknown) => console.warn('[coding]', 'The agents daemon is not available.', error))))
			return daemon!.turn(held.id, { script: workerPath('coder'), cwd, env });
		const child = utilityProcess.fork(workerPath('coder'), [], { serviceName: `Kucedr ${name}`, cwd, env });
		return {
			listen: (heard) => {
				child.on('exit', (code) => heard({ type: 'exit', code }));
				child.on('message', (message: FromHost) => heard(message));
			},
			post: (message) => void child.postMessage(message),
			end: async () => {
				if (child.pid) await killTree(child.pid);
				child.kill();
			},
		};
	}

	// message: what the process is to do; none for a turn that runs already.
	private async host(message: HostRun | HostCall | undefined, { signal, context, auth, ask }: Listener): Promise<unknown> {
		requireUnrestrictedNetwork();
		await mkdir(this.options.directory, { recursive: true });
		const { listen, post, end } = await this.child(message?.type === 'run' ? message.cwd : this.options.directory, context?.held);
		let stopTimer: NodeJS.Timeout | undefined;
		let fail: (error: Error) => void;
		const abort = (): void => {
			post({ type: 'abort' });
			// An agent that does not stop by itself is ended below; the agents daemon tells nobody when it does that.
			stopTimer = setTimeout(() => fail(new Error(phrase('harnessNotStopped', { name: this.options.name }))), 3000);
		};
		signal?.addEventListener('abort', abort, { once: true });
		const steers = new Map<string, (taken: boolean) => void>();
		context?.onSteer(
			(text) =>
				new Promise<boolean>((resolve) => {
					const id = randomUUID();
					steers.set(id, resolve);
					post({ type: 'steer', id, text });
				})
		);
		try {
			signal?.throwIfAborted();
			return await new Promise<unknown>((resolve, reject) => {
				fail = reject;
				listen((reply) => {
					if (reply.type === 'exit') reject(new Error(phrase('harnessStopped', { name: this.options.name, code: reply.code })));
					else if (reply.type === 'done') resolve(reply.output);
					else if (reply.type === 'error') reject(new Error(reply.message));
					else if (reply.type === 'steered') {
						steers.get(reply.id)?.(reply.taken);
						steers.delete(reply.id);
					} else if (reply.type === 'auth') auth?.(reply.event);
					else if (reply.type === 'approve' && ask) {
						const question = reply.request.questions?.[0];
						void ask({
							type: 'prompt',
							message: question?.question ?? reply.request.toolName,
							...(question?.options ? { options: question.options } : {}),
							...(question?.secret ? { secret: true } : {}),
							...(question?.provider ? { provider: question.provider } : {}),
						})
							.then(
								(answer) => ({ approved: true, answers: question ? { [question.id]: answer } : {} }),
								() => ({ approved: false })
							)
							.then((response) => post({ type: 'approval', requestId: reply.requestId, response }));
					} else if (!context) return;
					else if (reply.type === 'event') context.emit(reply.event);
					else if (reply.type === 'session')
						void context
							.saveSession(reply.id)
							.catch((error: unknown) => console.error('[coding] Could not save the session', error));
					else if (reply.type === 'approve')
						void context
							.approve(reply.request)
							.catch((error: unknown) => {
								console.error('[coding] The approval failed and was refused', error);
								return { approved: false };
							})
							.then((response) => post({ type: 'approval', requestId: reply.requestId, response }));
				});
				if (!message) return;
				post({ type: 'phrases', texts: spoken.texts });
				post(message);
			});
		} finally {
			signal?.removeEventListener('abort', abort);
			clearTimeout(stopTimer);
			for (const resolve of steers.values()) resolve(false);
			await end();
		}
	}
}
