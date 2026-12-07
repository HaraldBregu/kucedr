import { createRequire } from 'node:module';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { query } from '@anthropic-ai/claude-agent-sdk';
import type { CodingModel } from '../../../shared/coding_types';
import type { AgentModule, SdkAdapter } from '../host/protocol';
import { unpacked } from '../host/unpacked';

const READ_ONLY = ['Read', 'Grep', 'Glob'];
const EDITS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

// ponytail: glibc binary only, musl Linux falls back to the SDK's own lookup and its error.
const executable = (): string =>
	unpacked(
		createRequire(import.meta.url).resolve(
			`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/claude${process.platform === 'win32' ? '.exe' : ''}`
		)
	);

// Every Claude model the API key can use.
const catalog: AgentModule['catalog'] = async (_home, apiKey) => {
	const models: CodingModel[] = [];
	for await (const model of new Anthropic({ apiKey }).models.list())
		models.push({ id: model.id, name: model.display_name, reasoning: true, contextWindow: model.max_input_tokens ?? 0 });
	return { account: 'api_key', models };
};

// Claude Code runs with the API key saved in Settings > Coding. Its settings and sessions stay under
// Kucedr's data, and every tool that changes or runs something asks Kucedr first.
const runClaude: SdkAdapter = async (run, io) => {
	if (!run.apiKey) throw new Error('Save an Anthropic API key for Claude in Settings > Coding.');
	const abortController = new AbortController();
	io.signal.addEventListener('abort', () => abortController.abort(), { once: true });
	const tools = new Map<string, string>();
	const paths = new Map<string, string>();
	let saved = false;
	for await (const message of query({
		prompt: run.input,
		options: {
			cwd: run.cwd,
			abortController,
			pathToClaudeCodeExecutable: executable(),
			env: {
				...process.env,
				ANTHROPIC_API_KEY: run.apiKey,
				CLAUDE_CONFIG_DIR: path.join(run.home, 'config'),
				CLAUDE_AGENT_SDK_CLIENT_APP: 'kucedr',
				// Commands the agent runs, a repo's test script among them, do not see the API key.
				CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: '1',
			},
			// A cloned repo's .claude/settings.json would otherwise run its hooks at every turn and
			// allow tools past Kucedr's approval.
			settingSources: [],
			includePartialMessages: true,
			permissionMode: 'default',
			...(run.readOnly ? { tools: READ_ONLY } : {}),
			...(run.modelId ? { model: run.modelId } : {}),
			effort: run.thinking === 'off' || run.thinking === 'minimal' ? 'low' : run.thinking,
			...(run.sessionId ? { resume: run.sessionId } : {}),
			canUseTool: async (toolName, input) => {
				if (READ_ONLY.includes(toolName)) return { behavior: 'allow', updatedInput: input };
				if (run.readOnly) return { behavior: 'deny', message: 'This session is read only.' };
				const command = input.command ?? input.file_path ?? input.path ?? toolName;
				const approved = await io.approve(toolName, { command: typeof command === 'string' ? command : toolName });
				return approved ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: 'The user declined this.' };
			},
		},
	})) {
		if (!saved && 'session_id' in message && message.session_id) {
			saved = true;
			io.saveSession(message.session_id);
		}
		if ('parent_tool_use_id' in message && message.parent_tool_use_id) continue;
		if (message.type === 'stream_event' && message.event.type === 'content_block_delta') {
			const { delta } = message.event;
			if (delta.type === 'text_delta') io.emit({ type: 'text-delta', delta: delta.text });
			else if (delta.type === 'thinking_delta') io.emit({ type: 'thinking-delta', delta: delta.thinking });
		} else if (message.type === 'assistant') {
			for (const block of message.message.content) {
				if (block.type !== 'tool_use') continue;
				const input = (block.input ?? {}) as Record<string, unknown>;
				tools.set(block.id, block.name);
				if (typeof input.file_path === 'string') paths.set(block.id, path.resolve(run.cwd, input.file_path));
				if (block.name === 'Bash')
					io.emit({ type: 'command-start', commandId: block.id, command: String(input.command ?? '') });
				else io.emit({ type: 'tool-start', toolCallId: block.id, toolName: block.name });
			}
		} else if (message.type === 'user' && Array.isArray(message.message.content)) {
			for (const block of message.message.content) {
				if (block.type !== 'tool_result') continue;
				const toolName = tools.get(block.tool_use_id);
				if (!toolName) continue;
				const failed = block.is_error === true;
				const file = paths.get(block.tool_use_id);
				if (toolName === 'Bash')
					io.emit({ type: 'command-end', commandId: block.tool_use_id, exitCode: failed ? 1 : 0, cancelled: false, truncated: false });
				else
					io.emit({
						type: 'tool-end',
						toolCallId: block.tool_use_id,
						toolName,
						isError: failed,
						...(EDITS.includes(toolName) && file && !failed ? { paths: [file] } : {}),
					});
			}
		} else if (message.type === 'result') {
			if (io.signal.aborted) throw new Error('Claude run cancelled.');
			if (message.subtype === 'success' && !message.is_error) return message.result;
			if (message.subtype === 'success') throw new Error(message.result);
			throw new Error(message.errors?.join('\n') || `Claude stopped: ${message.subtype}.`);
		}
	}
	throw new Error('Claude run cancelled.');
};

export default { run: runClaude, catalog } satisfies AgentModule;
