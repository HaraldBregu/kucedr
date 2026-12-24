import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
	deleteSession,
	query,
	type McpServerConfig,
	type ModelUsage,
	type Query,
	type SDKResultMessage,
	type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import type { CodingFile, CodingModel, CodingUsage } from '../../../shared/coding_types';
import { TOOLS_SERVER } from '../../../shared/hook';
import type { AgentModule, HostIO, HostRun, HostTools, SdkAdapter } from '../host/protocol';
import { callTool } from '../host/tools';
import { anthropicClient } from '../../shared/anthropic_client';
import { claudeDenies } from '../../shared/claude_denies';
import { mountSkills } from '../skills/mount';
import { installed } from './installed';
import { EXCLUDED, excluded } from './excluded';
import { hidden } from './hidden';
import { phrase } from '../../phrase';

// Skill loads the instructions of one of Kucedr's skills; what a skill then runs asks like any command.
const READ_ONLY = ['Read', 'Grep', 'Glob', 'Skill'];
// The tools a coding session needs. Claude's others, such as ScheduleWakeup or EnterWorktree, start work
// Kucedr cannot see or end, or leave the session's folder. Workflow comes with ultracode: the turn waits for it.
const TOOLS = [
	...READ_ONLY,
	'Agent',
	'AskUserQuestion',
	'Bash',
	'Edit',
	'NotebookEdit',
	'TaskCreate',
	'TaskGet',
	'TaskList',
	'TaskStop',
	'TaskUpdate',
	'WebFetch',
	'WebSearch',
	'Write',
];
const EDITS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

const executable = (): string => installed('claude');

const config = (home: string): string => path.join(home, 'config');

// Claude's settings and sign-in stay under Kucedr's data. Without an API key Claude uses the account
// signed in there, never a key or token from the user's shell.
const environment = (home: string, apiKey?: string): NodeJS.ProcessEnv => {
	const env = { ...process.env, CLAUDE_CONFIG_DIR: config(home), CLAUDE_AGENT_SDK_CLIENT_APP: `kucedr/${__APP_VERSION__}` };
	for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN']) delete env[name];
	return apiKey ? { ...env, ANTHROPIC_API_KEY: apiKey } : env;
};

// Runs one command of the installed Claude program, such as `auth status`.
const cli = (home: string, args: string[], signal?: AbortSignal): Promise<{ stdout: string }> =>
	promisify(execFile)(executable(), args, { env: environment(home), windowsHide: true, ...(signal ? { signal } : {}) });

// `auth status` exits with 1 when nobody is signed in and still prints its answer.
const signedIn = async (home: string): Promise<boolean> =>
	/"loggedIn":\s*true/.test(
		(await cli(home, ['auth', 'status', '--json']).catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? '' }))).stdout
	);

// Asks the CLI a question as a run starts it; no model is called.
const inquire = async <T>(home: string, env: NodeJS.ProcessEnv, question: (conversation: Query) => Promise<T>): Promise<T> => {
	const abortController = new AbortController();
	const conversation = query({
		// No message is sent: the stream only keeps the CLI open for the question.
		prompt: {
			[Symbol.asyncIterator]: () => ({
				next: () =>
					new Promise<IteratorResult<SDKUserMessage>>((resolve) =>
						abortController.signal.addEventListener('abort', () => resolve({ done: true, value: undefined }), { once: true })
					),
			}),
		},
		options: {
			cwd: home,
			abortController,
			pathToClaudeCodeExecutable: executable(),
			env,
			settingSources: [],
			skills: [],
			tools: TOOLS,
		},
	});
	try {
		return await question(conversation);
	} finally {
		abortController.abort();
	}
};

// Every Claude model the API key can use, or the ones the signed-in Claude account's plan offers; in a terminal, the ones the user's
// own Claude Code offers, with their own sign-in.
const catalog: AgentModule['catalog'] = async (home, apiKey, terminal) => {
	const models: CodingModel[] = [];
	if (apiKey && !terminal) {
		for await (const model of anthropicClient({ apiKey }).models.list())
			models.push({ id: model.id, name: model.display_name, reasoning: true, contextWindow: model.max_input_tokens ?? 0 });
		return { account: 'api_key', models };
	}
	if (!terminal && !(await signedIn(home))) return { models };
	// Ultracode needs a model with the xhigh effort, as Claude Code's docs say.
	for (const model of await inquire(home, terminal ? process.env : environment(home), (conversation) => conversation.supportedModels()))
		models.push({
			id: model.value,
			name: model.displayName,
			reasoning: model.supportsEffort === true,
			contextWindow: 0,
			...(model.supportedEffortLevels ? { thinkingLevels: model.supportedEffortLevels } : {}),
			...(model.supportedEffortLevels?.includes('xhigh') ? { ultra: true } : {}),
		});
	return terminal ? { models } : { account: 'oauth', models };
};

const ask = async (io: HostIO, question: string, options?: string[]): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [{ id: 'answer', question, ...(options ? { options } : { secret: true, provider: 'anthropic' }) }],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error(phrase('agentSignInCancelled'));
	return answer;
};

// Signs Claude in with a Claude account, such as a Pro or Max plan, or with an Anthropic API key. The
// account's sign-in is Claude's own: the installed program opens Anthropic's page in the browser and keeps
// what it gets; Kucedr never sees it. The API key goes to Kucedr's credentials.
// ponytail: no pasted code for a browser on another machine; add it when someone signs in over SSH.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const key = phrase('agentKeyOf', { name: 'Anthropic' });
	if ((await ask(io, phrase('agentSignInWith', { name: 'Claude' }), [phrase('agentAccount', { name: 'Claude' }), key])) === key)
		return { configured: true, type: 'api_key', source: 'anthropic', apiKey: await ask(io, phrase('agentPasteKey', { name: 'Anthropic' })) };
	await cli(home, ['auth', 'login', '--claudeai'], io.signal).catch((error: { stderr?: string }) => {
		throw new Error(error.stderr?.trim().split('\n').at(-1) || phrase('agentSignInFailed', { name: 'Claude' }));
	});
	return { configured: true, type: 'oauth', source: 'claude.ai' };
};

const logout: AgentModule['logout'] = async (home) => {
	await cli(home, ['auth', 'logout']);
};

// The project's CLAUDE.md files, from the folder up to the home folder, read as text: loading them
// through Claude's project settings would also run the repo's hooks and honor its permission rules.
const memory = async (run: HostRun): Promise<string> => {
	const parts: string[] = [];
	const home = homedir();
	for (let folder = run.cwd; folder !== home && folder !== path.dirname(folder); folder = path.dirname(folder))
		for (const file of [path.join(folder, 'CLAUDE.md'), path.join(folder, '.claude', 'CLAUDE.md')]) {
			const text = hidden(run, file) ? '' : (await readFile(file, 'utf8').catch(() => '')).trim();
			if (text) parts.unshift(`Contents of ${file} (project instructions, checked into the codebase):\n\n${text}`);
		}
	return parts.join('\n\n');
};

// The SDK words a failed turn for its own CLI; the session shows only the reason.
async function* plain<T>(messages: AsyncIterable<T>): AsyncGenerator<T> {
	try {
		yield* messages;
	} catch (error) {
		if (error instanceof Error) error.message = error.message.replace(/^Claude Code returned an error result: /, '');
		throw error;
	}
}

// Images and PDFs go ahead of the text, as Anthropic advises.
const user = (text: string, files: readonly CodingFile[] = []): SDKUserMessage => ({
	type: 'user',
	message: {
		role: 'user',
		content: files.length
			? [
					...files.map((file) =>
						file.mimeType === 'application/pdf'
							? { type: 'document' as const, source: { type: 'base64' as const, media_type: 'application/pdf' as const, data: file.base64 } }
							: {
									type: 'image' as const,
									source: { type: 'base64' as const, media_type: file.mimeType as 'image/png', data: file.base64 },
								}
					),
					...(text ? [{ type: 'text' as const, text }] : []),
				]
			: text,
	},
	parent_tool_use_id: null,
});

// The app's own tools as a server in this process, which an older Claude Code takes too, as it would not one at an address. They
// are in the prompt from the start, not behind a tool search.
const offer = (tools: HostTools): Record<string, McpServerConfig> => {
	const instance = new McpServer({ name: TOOLS_SERVER, version: '1.0.0' }, { capabilities: { tools: {} } });
	instance.server.setRequestHandler(ListToolsRequestSchema, () => ({
		tools: tools.list.map((tool) => ({ ...tool, _meta: { 'anthropic/alwaysLoad': true } })),
	}));
	instance.server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) =>
		callTool(tools, params.name, params.arguments, signal).then(
			(text) => ({ content: [{ type: 'text' as const, text }] }),
			(error: Error) => ({ content: [{ type: 'text' as const, text: error.message }], isError: true })
		)
	);
	return { [TOOLS_SERVER]: { type: 'sdk', name: TOOLS_SERVER, instance } };
};

// The session's running totals, every model Claude used counted in; the cost is its own estimate.
const spent = ({ modelUsage, total_cost_usd: cost }: SDKResultMessage): CodingUsage => {
	const sum = (count: (model: ModelUsage) => number): number =>
		Object.values(modelUsage).reduce((total, model) => total + count(model), 0);
	const cachedTokens = sum((model) => model.cacheReadInputTokens);
	return {
		inputTokens: sum((model) => model.inputTokens + model.cacheCreationInputTokens) + cachedTokens,
		outputTokens: sum((model) => model.outputTokens),
		cachedTokens,
		...(cost > 0 ? { cost } : {}),
	};
};

// Claude runs with the API key or the Claude account from Settings > Coding. Its settings and sessions stay under
// Kucedr's data, and every tool that changes or runs something asks Kucedr first. The prompt and any
// correction go in as a stream, so a correction reaches the turn that is running.
const runClaude: SdkAdapter = async (run, io) => {
	const abortController = new AbortController();
	io.signal.addEventListener('abort', () => abortController.abort(), { once: true });
	const inbox = [user(run.input, run.files)];
	let finished = false;
	// A message sent since Claude last started working: it may have joined that work or still be on its way.
	let late = false;
	let grace: NodeJS.Timeout | undefined;
	let wake: (() => void) | undefined;
	io.onSteer((text) => {
		if (finished) return false;
		clearTimeout(grace);
		inbox.push(user(text));
		wake?.();
		return true;
	});
	async function* prompt(): AsyncGenerator<SDKUserMessage> {
		while (!finished) {
			while (inbox.length) {
				late = true;
				yield inbox.shift()!;
			}
			await new Promise<void>((resolve) => (wake = resolve));
		}
	}
	const append = [await memory(run), run.system].filter(Boolean).join('\n\n');
	const skills = await mountSkills('claude', run.home, run.skills ?? []);
	const tools = new Map<string, string>();
	const paths = new Map<string, string>();
	let saved = false;
	let states = false;
	let idle = false;
	// Ultracode's workflows run in the background and wake Claude with their result once they end.
	let workflows = 0;
	let spoke = false;
	let gap = false;
	let result: SDKResultMessage | undefined;
	const conversation = query({
		prompt: prompt(),
		options: {
			cwd: run.cwd,
			abortController,
			pathToClaudeCodeExecutable: executable(),
			env: {
				...environment(run.home, run.apiKey),
				// Says when every message, corrections included, has been handled.
				CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: '1',
				// Commands the agent runs, a repo's test script among them, do not see the API key.
				CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: '1',
				// Commands run in bash with the login environment Kucedr already resolved: with the user's
				// zsh, Claude snapshots its interactive config first, which can take seconds every turn.
				...(process.platform !== 'win32' && existsSync('/bin/bash') ? { CLAUDE_CODE_SHELL: '/bin/bash' } : {}),
			},
			// Claude's own coding instructions; without a preset the SDK sends an empty system prompt.
			systemPrompt: { type: 'preset', preset: 'claude_code', ...(append ? { append } : {}) },
			// A cloned repo's .claude/settings.json would otherwise run its hooks at every turn and
			// allow tools past Kucedr's approval.
			settingSources: [],
			// Kucedr's skills come in as the skills of a local plugin, the folder above them, and only
			// they are on: Claude's own, such as loop or update-config, are not. A command written
			// inline in a skill would run on load, before Kucedr could ask, so none does.
			plugins: [{ type: 'local', path: path.dirname(skills) }],
			skills: (run.skills ?? []).map((skill) => `${path.basename(path.dirname(skills))}:${skill.name}`),
			settings: {
				disableSkillShellExecution: true,
				cleanupPeriodDays: 3650,
				...(run.ultra ? { ultracode: true } : {}),
				...(run.excluded?.length ? { permissions: { deny: claudeDenies(run.excluded) } } : {}),
			},
			includePartialMessages: true,
			permissionMode: run.plan ? 'plan' : 'default',
			tools: run.readOnly ? READ_ONLY : run.ultra ? [...TOOLS, 'Workflow'] : TOOLS,
			...(run.modelId || run.defaultModel ? { model: run.modelId ?? 'default' } : {}),
			effort: run.thinking === 'off' || run.thinking === 'minimal' ? 'low' : run.thinking,
			...(run.sessionId ? { resume: run.sessionId } : {}),
			...(run.tools ? { mcpServers: offer(run.tools) } : {}),
			canUseTool: async (toolName, input) => {
				if (toolName.startsWith(`mcp__${TOOLS_SERVER}__`)) return { behavior: 'allow', updatedInput: input };
				if (excluded(run, input)) return { behavior: 'deny', message: EXCLUDED };
				if (READ_ONLY.includes(toolName))
					return hidden(run, input)
						? { behavior: 'deny', message: 'Kucedr keeps keys and sign-ins there.' }
						: { behavior: 'allow', updatedInput: input };
				// A question is answered only when the session's chat has the user in it; otherwise it ends up in the reply.
				if (toolName === 'AskUserQuestion') {
					const questions = (Array.isArray(input.questions) ? input.questions : []) as {
						question?: unknown;
						options?: { label?: unknown }[];
					}[];
					const { approved, answers } = await io.ask({
						toolName,
						input,
						kind: 'input',
						questions: questions.map((item, index) => ({
							id: String(index),
							question: String(item.question ?? ''),
							...(Array.isArray(item.options) ? { options: item.options.map((option) => String(option.label ?? '')) } : {}),
						})),
					});
					if (approved && answers)
						return {
							behavior: 'allow',
							updatedInput: {
								...input,
								answers: Object.fromEntries(questions.map((item, index) => [String(item.question ?? ''), answers[String(index)] ?? ''])),
							},
						};
					return {
						behavior: 'deny',
						message: 'Nobody can answer while you work. Do what you can without the answer, then end your reply with these questions.',
					};
				}
				if (run.readOnly) return { behavior: 'deny', message: 'This session is read only.' };
				if (run.plan && (toolName === 'Bash' || EDITS.includes(toolName))) return { behavior: 'deny', message: 'Plan mode is on: nothing is changed. Put it in your plan.' };
				const command =
					input.command ?? input.file_path ?? input.notebook_path ?? input.path ?? input.url ?? input.query ?? input.prompt;
				const approved = await io.approve(toolName, { command: typeof command === 'string' ? command : JSON.stringify(input) });
				return approved ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: 'The user declined this.' };
			},
		},
	});
	// Claude has answered and nothing is waiting: closing the conversation stops the CLI, which would
	// otherwise wait up to ten minutes for a shell it left running in the background. That shell ends first.
	const finish = (): void => {
		finished = true;
		wake?.();
		void io.reap().finally(() => conversation.close());
	};
	for await (const message of plain(conversation)) {
		if (!saved && 'session_id' in message && message.session_id) {
			saved = true;
			io.saveSession(message.session_id);
		}
		if (message.type === 'system' && message.subtype === 'background_tasks_changed') {
			const running = message.tasks.filter((task) => task.task_type === 'workflow').length;
			// A workflow that ended is on its way to Claude as a message.
			if (running < workflows) late = true;
			workflows = running;
		}
		if (message.type === 'system' && message.subtype === 'session_state_changed') {
			states = true;
			idle = message.state === 'idle';
			if (message.state === 'running') {
				late = false;
				clearTimeout(grace);
			}
		}
		if (
			message.type === 'system' &&
			(message.subtype === 'session_state_changed' || message.subtype === 'background_tasks_changed') &&
			idle &&
			result &&
			!inbox.length &&
			!workflows
		) {
			clearTimeout(grace);
			// A late message still on its way sets Claude running again within moments.
			if (late) grace = setTimeout(finish, 2000);
			else finish();
		}
		if ('parent_tool_use_id' in message && message.parent_tool_use_id) continue;
		if (message.type === 'stream_event' && message.event.type === 'message_start') gap = spoke;
		else if (message.type === 'stream_event' && message.event.type === 'content_block_delta') {
			const { delta } = message.event;
			if (delta.type === 'text_delta') {
				// Each response of the model starts a new paragraph of the session's text.
				if (gap) io.emit({ type: 'text-delta', delta: '\n\n' });
				gap = false;
				spoke = true;
				io.emit({ type: 'text-delta', delta: delta.text });
			} else if (delta.type === 'thinking_delta') io.emit({ type: 'thinking-delta', delta: delta.thinking });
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
				if (toolName === 'Bash') {
					const output =
						typeof block.content === 'string'
							? block.content
							: (block.content ?? []).map((part) => (part.type === 'text' ? part.text : '')).join('');
					if (output) io.emit({ type: 'command-output', commandId: block.tool_use_id, delta: output });
					io.emit({ type: 'command-end', commandId: block.tool_use_id, exitCode: failed ? 1 : 0, cancelled: false, truncated: false });
				} else
					io.emit({
						type: 'tool-end',
						toolCallId: block.tool_use_id,
						toolName,
						isError: failed,
						...(EDITS.includes(toolName) && file && !failed ? { paths: [file] } : {}),
					});
			}
		} else if (message.type === 'result') {
			result = message;
			io.emit({ type: 'usage', ...spent(message) });
			// A Claude that reports no session states ends with its first result.
			if (!states) finish();
		}
	}
	clearTimeout(grace);
	if (io.signal.aborted || !result) throw new Error(phrase('harnessCancelled', { name: 'Claude' }));
	if (result.subtype === 'success' && !result.is_error) return result.result;
	if (result.subtype === 'success') throw new Error(result.result);
	throw new Error(result.errors?.join('\n') || phrase('agentStoppedWith', { name: 'Claude', reason: result.subtype }));
};

const removeSession: AgentModule['deleteSession'] = async (home, id) => {
	process.env.CLAUDE_CONFIG_DIR = config(home);
	await deleteSession(id);
};

// Claude's slash commands.
const commands: AgentModule['commands'] = async (home, apiKey) =>
	(await inquire(home, environment(home, apiKey), (conversation) => conversation.supportedCommands()))
		.filter(({ name }) => !name.startsWith('_'))
		.map(({ name, description, argumentHint }) => ({ name, description, ...(argumentHint ? { hint: argumentHint } : {}) }));

export default { run: runClaude, catalog, commands, login, logout, deleteSession: removeSession } satisfies AgentModule;
