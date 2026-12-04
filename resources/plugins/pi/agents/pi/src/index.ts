import path from 'node:path';
import {
	createAgentSession,
	DefaultResourceLoader,
	ModelRuntime,
	SessionManager,
	SettingsManager,
	type ExtensionFactory,
} from '@earendil-works/pi-coding-agent';
import type { AgentModule, SdkAdapter } from '../../../../../../src/main/coding/host/protocol';

const READ_ONLY = ['read', 'grep', 'find', 'ls'];

// Pi runs in this process. It uses the model and key chosen in Kucedr, keeps its settings and
// sessions under Kucedr's data, and asks Kucedr before any tool that changes or runs something.
const runPi: SdkAdapter = async (run, io) => {
	if (!run.model) throw new Error('Choose a model for Pi in Settings > Coding.');
	const agentDir = path.join(run.home, 'agent');
	const sessionDir = path.join(run.home, 'sessions');
	const runtime = await ModelRuntime.create({
		authPath: path.join(agentDir, 'auth.json'),
		modelsPath: null,
		refreshOnCreate: false,
	});
	let { provider } = run.model;
	if (!runtime.getModel(provider, run.model.id)) {
		if (!run.model.baseUrl) throw new Error(`Pi does not know the model ${provider}/${run.model.id}.`);
		provider = `kucedr-${provider}`;
		runtime.registerProvider(provider, {
			baseUrl: run.model.baseUrl,
			apiKey: run.model.apiKey,
			api: 'openai-completions',
			models: [
				{
					id: run.model.id,
					name: run.model.id,
					input: ['text'],
					cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
					reasoning: false,
					contextWindow: 128_000,
					maxTokens: 16_384,
				},
			],
		});
	}
	await runtime.setRuntimeApiKey(provider, run.model.apiKey);
	const model = runtime.getModel(provider, run.model.id);
	if (!model) throw new Error(`Pi could not load the model ${provider}/${run.model.id}.`);

	const gate: ExtensionFactory = (pi) => {
		pi.on('tool_call', async (event) => {
			if (READ_ONLY.includes(event.toolName)) return undefined;
			if (run.readOnly) return { block: true, reason: 'This session is read only.' };
			const input = event.input as Record<string, unknown>;
			const approved = await io.approve(event.toolName, {
				command: typeof input.command === 'string' ? input.command : input.path ?? event.toolName,
			});
			return approved ? undefined : { block: true, reason: 'The user declined this.' };
		});
	};
	const settingsManager = SettingsManager.inMemory();
	const resourceLoader = new DefaultResourceLoader({
		cwd: run.cwd,
		agentDir,
		settingsManager,
		extensionFactories: [gate],
		noSkills: true,
		noPromptTemplates: true,
		noThemes: true,
	});
	await resourceLoader.reload();
	const existing = run.sessionId && SessionManager.findById(run.cwd, run.sessionId, sessionDir);
	const sessionManager = existing
		? SessionManager.open(existing, sessionDir)
		: SessionManager.create(run.cwd, sessionDir);
	const { session } = await createAgentSession({
		cwd: run.cwd,
		agentDir,
		modelRuntime: runtime,
		model,
		thinkingLevel: run.thinking,
		...(run.readOnly ? { tools: READ_ONLY } : {}),
		resourceLoader,
		sessionManager,
		settingsManager,
	});
	io.saveSession(sessionManager.getSessionId());
	const paths = new Map<string, string>();
	session.subscribe((event) => {
		if (event.type === 'message_update') {
			const delta = event.assistantMessageEvent;
			if (delta.type === 'text_delta') io.emit({ type: 'text-delta', delta: delta.delta });
			else if (delta.type === 'thinking_delta') io.emit({ type: 'thinking-delta', delta: delta.delta });
		} else if (event.type === 'tool_execution_start') {
			const args = (event.args ?? {}) as Record<string, unknown>;
			if (typeof args.path === 'string') paths.set(event.toolCallId, path.resolve(run.cwd, args.path));
			if (event.toolName === 'bash')
				io.emit({ type: 'command-start', commandId: event.toolCallId, command: String(args.command ?? '') });
			else io.emit({ type: 'tool-start', toolCallId: event.toolCallId, toolName: event.toolName });
		} else if (event.type === 'tool_execution_end') {
			if (event.toolName === 'bash')
				io.emit({
					type: 'command-end',
					commandId: event.toolCallId,
					exitCode: event.isError ? 1 : 0,
					cancelled: false,
					truncated: false,
				});
			else {
				const changed = (event.toolName === 'edit' || event.toolName === 'write') && !event.isError;
				const file = paths.get(event.toolCallId);
				io.emit({
					type: 'tool-end',
					toolCallId: event.toolCallId,
					toolName: event.toolName,
					isError: event.isError,
					...(changed && file ? { paths: [file] } : {}),
				});
			}
		}
	});
	io.onSteer((text) => void session.steer(text).catch(() => undefined));
	io.signal.addEventListener('abort', () => void session.abort().catch(() => undefined), { once: true });
	try {
		await session.prompt(run.input);
		if (io.signal.aborted) throw new Error('Pi run cancelled.');
		return session.getLastAssistantText() ?? '';
	} finally {
		session.dispose();
	}
};

export default { run: runPi } satisfies AgentModule;
