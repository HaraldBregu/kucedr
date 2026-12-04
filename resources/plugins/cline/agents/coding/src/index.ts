import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Agent, createDefaultExecutors, createDefaultTools, Llms } from '@cline/sdk';
import type { AgentModule, SdkAdapter } from '../../../../../../src/main/coding/host/protocol';

const READ_ONLY = ['read_files', 'search_codebase'];
const PROVIDERS: Record<string, string> = { openai: 'openai-native', google: 'gemini' };
type AgentMessage = NonNullable<ConstructorParameters<typeof Agent>[0]['initialMessages']>[number];

// Cline runs in this process with the model and key chosen in Kucedr. Its history is kept under
// Kucedr's data, and every tool that changes or runs something asks Kucedr first.
const runCline: SdkAdapter = async (run, io) => {
	if (!run.model) throw new Error('Choose a model for Cline in Settings > Coding.');
	const sessionId = run.sessionId ?? randomUUID();
	const file = path.join(run.home, 'sessions', `${sessionId.replace(/[^\w-]/g, '')}.json`);
	const history = run.sessionId
		? (JSON.parse(await readFile(file, 'utf8').catch(() => '[]')) as AgentMessage[])
		: [];
	const tools = createDefaultTools({
		executors: createDefaultExecutors(),
		cwd: run.cwd,
		enableReadFiles: true,
		enableSearch: true,
		enableBash: !run.readOnly,
		enableEditor: !run.readOnly,
		enableApplyPatch: !run.readOnly,
		enableWebFetch: false,
		enableSkills: false,
	});
	const named = PROVIDERS[run.model.provider] ?? run.model.provider;
	const providerId = Llms.isBuiltInProviderId(named) ? named : 'openai-compatible';
	if (providerId === 'openai-compatible' && !run.model.baseUrl)
		throw new Error(`Cline does not support the provider ${run.model.provider}.`);
	const steering: string[] = [];
	const agent = new Agent({
		providerId,
		modelId: run.model.id,
		apiKey: run.model.apiKey,
		...(run.model.baseUrl ? { baseUrl: run.model.baseUrl } : {}),
		tools,
		toolPolicies: Object.fromEntries(
			tools.map((tool) => [tool.name, { autoApprove: READ_ONLY.includes(tool.name) }])
		),
		requestToolApproval: async (request) => {
			if (READ_ONLY.includes(request.toolName)) return { approved: true };
			const input = (request.input ?? {}) as Record<string, unknown>;
			const summary = Array.isArray(input.commands)
				? input.commands.join(' && ')
				: (input.path ?? input.input ?? request.toolName);
			const approved = await io.approve(request.toolName, {
				command: typeof summary === 'string' ? summary : JSON.stringify(summary).slice(0, 200),
			});
			return approved ? { approved } : { approved, reason: 'The user declined this.' };
		},
		consumePendingUserMessage: () => steering.shift(),
		...(history.length ? { initialMessages: history } : {}),
	});
	io.saveSession(sessionId);
	io.onSteer((text) => {
		steering.push(text);
		agent.notifyPendingUserMessage();
	});
	io.signal.addEventListener('abort', () => agent.abort(new Error('Cline run cancelled.')), { once: true });
	const paths = (input: unknown): string[] => {
		const value = (input ?? {}) as Record<string, unknown>;
		const found = [value.path, value.file_path, ...(Array.isArray(value.paths) ? value.paths : [])];
		if (typeof value.input === 'string')
			for (const match of value.input.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) found.push(match[1]);
		return found.filter((item): item is string => typeof item === 'string').map((item) => path.resolve(run.cwd, item));
	};
	agent.subscribe((event) => {
		if (event.type === 'assistant-text-delta') io.emit({ type: 'text-delta', delta: event.text });
		else if (event.type === 'assistant-reasoning-delta' && !event.redacted)
			io.emit({ type: 'thinking-delta', delta: event.text });
		else if (event.type === 'tool-started') {
			const { toolCallId, toolName, input } = event.toolCall;
			const value = (input ?? {}) as Record<string, unknown>;
			if (toolName === 'run_commands')
				io.emit({
					type: 'command-start',
					commandId: toolCallId,
					command: Array.isArray(value.commands) ? value.commands.join(' && ') : String(value.command ?? ''),
				});
			else io.emit({ type: 'tool-start', toolCallId, toolName });
		} else if (event.type === 'tool-finished') {
			const { toolCallId, toolName, input } = event.toolCall;
			const failed = JSON.stringify(event.message.content).includes('"isError":true');
			if (toolName === 'run_commands')
				io.emit({ type: 'command-end', commandId: toolCallId, exitCode: failed ? 1 : 0, cancelled: false, truncated: false });
			else
				io.emit({
					type: 'tool-end',
					toolCallId,
					toolName,
					isError: failed,
					...((toolName === 'editor' || toolName === 'apply_patch') && !failed ? { paths: paths(input) } : {}),
				});
		}
	});
	const result = await agent.run(run.input);
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, JSON.stringify(result.messages), { mode: 0o600 });
	if (io.signal.aborted || result.status === 'aborted') throw new Error('Cline run cancelled.');
	if (result.error) throw result.error;
	return result.outputText;
};

export default { run: runCline } satisfies AgentModule;
