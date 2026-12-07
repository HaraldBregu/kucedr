import { mkdir, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Codex, type ThreadItem } from '@openai/codex-sdk';
import type { AgentModule, SdkAdapter } from '../host/protocol';
import { unpacked } from '../host/unpacked';

// The bundled codex program and the helpers it expects on PATH, outside the asar archive once packaged.
const program = async (): Promise<{ executable: string; helpers: string }> => {
	const vendor = path.join(
		path.dirname(createRequire(import.meta.url).resolve(`@openai/codex-${process.platform}-${process.arch}/package.json`)),
		'vendor'
	);
	const [triple] = await readdir(vendor);
	const root = unpacked(path.join(vendor, triple));
	return {
		executable: path.join(root, 'bin', process.platform === 'win32' ? 'codex.exe' : 'codex'),
		helpers: path.join(root, 'codex-path'),
	};
};

// Codex runs with the OpenAI API key saved in Settings > Coding and keeps its threads under Kucedr's
// data. Codex asks nobody before a change: it works inside its sandbox, which a read-only session
// limits to reading.
const runCodex: SdkAdapter = async (run, io) => {
	if (!run.apiKey) throw new Error('Save an OpenAI API key for Codex in Settings > Coding.');
	const home = path.join(run.home, 'codex');
	await mkdir(home, { recursive: true });
	const { executable, helpers } = await program();
	const env = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	const codex = new Codex({
		apiKey: run.apiKey,
		codexPathOverride: executable,
		env: { ...env, CODEX_HOME: home, PATH: [helpers, env.PATH].filter(Boolean).join(path.delimiter) },
	});
	const options = {
		workingDirectory: run.cwd,
		skipGitRepoCheck: true,
		sandboxMode: run.readOnly ? ('read-only' as const) : ('workspace-write' as const),
		approvalPolicy: 'never' as const,
		...(run.modelId ? { model: run.modelId } : {}),
		modelReasoningEffort: run.thinking === 'off' ? ('minimal' as const) : run.thinking,
	};
	const thread = run.sessionId ? codex.resumeThread(run.sessionId, options) : codex.startThread(options);
	const { events } = await thread.runStreamed(run.input, { signal: io.signal });
	let output = '';
	const start = (item: ThreadItem): void => {
		if (item.type === 'command_execution') io.emit({ type: 'command-start', commandId: item.id, command: item.command });
		else if (item.type === 'mcp_tool_call') io.emit({ type: 'tool-start', toolCallId: item.id, toolName: item.tool });
		else if (item.type === 'web_search') io.emit({ type: 'tool-start', toolCallId: item.id, toolName: 'web_search' });
	};
	for await (const event of events) {
		if (event.type === 'thread.started') io.saveSession(event.thread_id);
		else if (event.type === 'item.started') start(event.item);
		else if (event.type === 'item.completed') {
			const { item } = event;
			if (item.type === 'agent_message') {
				output = item.text;
				io.emit({ type: 'text-delta', delta: item.text });
			} else if (item.type === 'reasoning') io.emit({ type: 'thinking-delta', delta: item.text });
			else if (item.type === 'command_execution')
				io.emit({
					type: 'command-end',
					commandId: item.id,
					exitCode: item.exit_code ?? (item.status === 'failed' ? 1 : 0),
					cancelled: false,
					truncated: false,
				});
			else if (item.type === 'file_change') {
				io.emit({ type: 'tool-start', toolCallId: item.id, toolName: 'apply_patch' });
				io.emit({
					type: 'tool-end',
					toolCallId: item.id,
					toolName: 'apply_patch',
					isError: item.status === 'failed',
					...(item.status === 'completed' ? { paths: item.changes.map((change) => path.resolve(run.cwd, change.path)) } : {}),
				});
			} else if (item.type === 'mcp_tool_call' || item.type === 'web_search')
				io.emit({
					type: 'tool-end',
					toolCallId: item.id,
					toolName: item.type === 'mcp_tool_call' ? item.tool : 'web_search',
					isError: item.type === 'mcp_tool_call' && item.status === 'failed',
				});
		} else if (event.type === 'turn.failed') throw new Error(event.error.message);
		else if (event.type === 'error') throw new Error(event.message);
	}
	if (io.signal.aborted) throw new Error('Codex run cancelled.');
	return output;
};

export default { run: runCodex } satisfies AgentModule;
