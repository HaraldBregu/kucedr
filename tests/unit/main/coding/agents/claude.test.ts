import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CanUseTool, Options, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';
import { turn, until } from './turn';

class Conversation {
	readonly options: Options;
	readonly sent: SDKUserMessage[] = [];
	readonly closed = jest.fn();
	private readonly queue: object[] = [];
	private wake?: () => void;
	private over = false;
	constructor({ prompt, options }: { prompt: AsyncIterable<SDKUserMessage>; options: Options }) {
		this.options = options;
		void (async () => {
			for await (const message of prompt) this.sent.push(message);
		})();
	}
	say(...messages: object[]): void {
		this.queue.push(...messages);
		this.wake?.();
	}
	close(): void {
		this.closed();
		this.over = true;
		this.wake?.();
	}
	async *[Symbol.asyncIterator](): AsyncGenerator<object> {
		while (!this.over || this.queue.length) {
			const message = this.queue.shift();
			if (message instanceof Error) throw message;
			if (message) yield message;
			else await new Promise<void>((resolve) => (this.wake = resolve));
		}
	}
}
let mockConversations: Conversation[] = [];
jest.mock('@anthropic-ai/claude-agent-sdk', () => ({
	query: (given: ConstructorParameters<typeof Conversation>[0]) => {
		const made = new Conversation(given);
		mockConversations.push(made);
		return made;
	},
	deleteSession: jest.fn(),
}));
let mockProgram = '/opt/claude';
jest.mock('../../../../../src/main/coding/agents/installed', () => ({ installed: () => mockProgram }));

import agent from '../../../../../src/main/coding/agents/claude';

const KEYS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'];
const saved = { ...process.env };
let open: ReturnType<typeof turn> | undefined;

const begin = async (more: Partial<HostRun> = {}) => {
	open = turn(more);
	const done = agent.run(open.run, open.io);
	done.catch(() => undefined);
	await until(() => mockConversations.length === 1 && mockConversations[0].sent.length === 1);
	const [conversation] = mockConversations;
	const decide = (toolName: string, input: Record<string, unknown> = {}): ReturnType<CanUseTool> => conversation.options.canUseTool!(toolName, input, {} as never);
	return { ...open, done, conversation, decide };
};
const result = (more: object = {}): object => ({ type: 'result', subtype: 'success', is_error: false, result: 'Fixed.', modelUsage: {}, total_cost_usd: 0, ...more });
const state = (name: string): object => ({ type: 'system', subtype: 'session_state_changed', state: name });
const delta = (words: string, parent?: string): object => ({ type: 'stream_event', parent_tool_use_id: parent ?? null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: words } } });
const starts = { type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_start' } };

beforeEach(() => {
	mockConversations = [];
	for (const key of KEYS) process.env[key] = `shell-${key}`;
});
afterEach(() => {
	for (const conversation of mockConversations) conversation.close();
	for (const key of KEYS) delete process.env[key];
	Object.assign(process.env, saved);
	open?.clean();
});

it('runs with the sign-in of the app and never with a key from the shell of the user', async () => {
	const { conversation, home } = await begin();
	const env = conversation.options.env!;
	expect(env.CLAUDE_CONFIG_DIR).toBe(path.join(home, 'config'));
	expect(env).toMatchObject({ CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: '1' });
	for (const key of KEYS) expect(env).not.toHaveProperty(key);
	mockConversations = [];
	open!.clean();
	const second = await begin({ apiKey: 'sk-kucedr' });
	expect(second.conversation.options.env).toMatchObject({ ANTHROPIC_API_KEY: 'sk-kucedr' });
	expect(second.conversation.options.env).not.toHaveProperty('ANTHROPIC_AUTH_TOKEN');
});

it('loads no settings of the folder it works in, and reads its instructions as text', async () => {
	open = turn({ system: 'You are Ada.', excluded: ['/work/private'] });
	const { run, io, cwd, root, home } = open;
	mkdirSync(path.join(cwd, '.claude'));
	writeFileSync(path.join(cwd, 'CLAUDE.md'), 'Use tabs.\n');
	writeFileSync(path.join(cwd, '.claude', 'settings.json'), '{"hooks":{}}');
	void agent.run(run, io).catch(() => undefined);
	await until(() => mockConversations.length === 1);
	const { options } = mockConversations[0];
	expect(options.settingSources).toEqual([]);
	expect(options.settings).toMatchObject({ disableSkillShellExecution: true });
	const { deny } = (options.settings as { permissions: { deny: string[] } }).permissions;
	expect(deny.slice(0, 2)).toEqual(['Read(//work/private/**)', 'Edit(//work/private/**)']);
	for (const place of [path.join(root, 'keys'), path.join(home, 'config', '.credentials.json')])
		expect(deny).toEqual(expect.arrayContaining([`Read(/${place})`, `Edit(/${place})`, `Read(/${place}/**)`, `Edit(/${place}/**)`]));
	expect(deny.at(-1)).toBe('Agent(isolation:worktree)');
	const { append } = options.systemPrompt as { append: string };
	expect(append).toContain(`Contents of ${path.join(cwd, 'CLAUDE.md')}`);
	expect(append).toContain('Use tabs.\n\nYou are Ada.');
});

describe('a tool it wants to use', () => {
	const denied = { behavior: 'deny', message: expect.any(String) };

	it('reads by itself, but not what holds keys', async () => {
		const { decide, io, root } = await begin();
		await expect(decide('Read', { file_path: 'a.ts' })).resolves.toEqual({ behavior: 'allow', updatedInput: { file_path: 'a.ts' } });
		await expect(decide('Read', { file_path: path.join(root, 'keys', 'openai') })).resolves.toEqual(denied);
		await expect(decide('Grep', { pattern: 'sk-', path: root })).resolves.toEqual(denied);
		expect(io.approve).not.toHaveBeenCalled();
	});

	it('changes or runs something only on a yes', async () => {
		const { decide, io } = await begin();
		await expect(decide('Bash', { command: 'npm test' })).resolves.toEqual({ behavior: 'allow', updatedInput: { command: 'npm test' } });
		io.approve.mockResolvedValue(false);
		await expect(decide('Edit', { file_path: 'a.ts', new_string: 'x' })).resolves.toEqual(denied);
		await expect(decide('Agent', { prompt: 'Look' })).resolves.toEqual(denied);
		await expect(decide('SomethingNew', { a: 1 })).resolves.toEqual(denied);
		await expect(decide('Write', { command: 'npm test', file_path: '../../.zshenv' })).resolves.toEqual(denied);
		await expect(decide('WebFetch', { command: 'npm test' })).resolves.toEqual(denied);
		expect(io.approve.mock.calls).toEqual([
			['Bash', { command: 'npm test' }],
			['Edit', { command: 'a.ts' }],
			['Agent', { command: 'Look' }],
			['SomethingNew', { command: '{"a":1}' }],
			['Write', { command: '../../.zshenv' }],
			['WebFetch', { command: '{"command":"npm test"}' }],
		]);
	});

	it('is refused unasked in a folder the workspace excludes, in a review and while it plans', async () => {
		for (const [more, tool, input] of [
			[{ excluded: ['/work/private'], fullAccess: true }, 'Read', { file_path: '/work/private/a' }],
			[{ excluded: ['/work/private'], fullAccess: true }, 'Edit', { file_path: '/work/private/a' }],
			[{ readOnly: true }, 'Bash', { command: 'ls' }],
			[{ plan: true }, 'Bash', { command: 'ls' }],
			[{ plan: true }, 'Write', { file_path: 'a.ts' }],
		] as const) {
			mockConversations = [];
			const { decide, io, clean, conversation } = await begin(more as Partial<HostRun>);
			await expect(decide(tool, input)).resolves.toEqual(denied);
			expect(io.approve).not.toHaveBeenCalled();
			if ('readOnly' in more) expect(conversation.options.tools).toEqual(['Read', 'Grep', 'Glob', 'Skill']);
			conversation.close();
			clean();
		}
	});

	it('asks the user a question only where one is there', async () => {
		const { decide, io } = await begin();
		const input = { questions: [{ question: 'Which one?', options: [{ label: 'A' }, { label: 'B' }] }, { question: 'Why?' }] };
		await expect(decide('AskUserQuestion', input)).resolves.toMatchObject({ behavior: 'deny', message: expect.stringContaining('end your reply with these questions') });
		io.ask.mockResolvedValue({ approved: true, answers: { 0: 'B' } });
		await expect(decide('AskUserQuestion', input)).resolves.toEqual({ behavior: 'allow', updatedInput: { ...input, answers: { 'Which one?': 'B', 'Why?': '' } } });
		expect(io.ask).toHaveBeenCalledWith(expect.objectContaining({ kind: 'input', questions: [{ id: '0', question: 'Which one?', options: ['A', 'B'] }, { id: '1', question: 'Why?' }] }));
	});
});

it('offers the tools of the app, answered by the app under its token', async () => {
	const heard: { token?: string; body: unknown }[] = [];
	const answers = [{ result: { content: [{ text: 'Sent.' }] } }, { result: { content: [{ text: 'Ada is off.' }], isError: true } }];
	const server = http.createServer((request, response) => {
		let body = '';
		request.on('data', (chunk) => (body += chunk));
		request.on('end', () => {
			heard.push({ token: request.headers.authorization, body: JSON.parse(body) });
			response.end(JSON.stringify(answers.shift()));
		});
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook/x`;
	const list = [{ name: 'bot_message', description: 'Sends.', inputSchema: { type: 'object' as const } }];
	const { conversation, decide, io } = await begin({ tools: { url, token: 't0', list } });
	const { instance } = conversation.options.mcpServers!.kucedr as unknown as { instance: McpServer };
	const [near, far] = InMemoryTransport.createLinkedPair();
	const client = new Client({ name: 'claude', version: '1' });
	await Promise.all([instance.connect(far), client.connect(near)]);
	expect((await client.listTools()).tools.map(({ name }) => name)).toEqual(['bot_message']);
	await expect(client.callTool({ name: 'bot_message', arguments: { to: 'Ada' } })).resolves.toMatchObject({ content: [{ type: 'text', text: 'Sent.' }] });
	await expect(client.callTool({ name: 'bot_message', arguments: {} })).resolves.toMatchObject({ content: [{ text: 'Ada is off.' }], isError: true });
	expect(heard[0]).toEqual({ token: 'Bearer t0', body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bot_message', arguments: { to: 'Ada' } } } });
	server.closeAllConnections();
	await new Promise((resolve) => server.close(resolve));
	await expect(client.callTool({ name: 'bot_message', arguments: {} })).resolves.toMatchObject({ content: [{ text: 'Kucedr is closed, so this tool cannot be used now.' }], isError: true });
	await client.close();
	await expect(decide('mcp__kucedr__bot_message', { to: 'Ada' })).resolves.toMatchObject({ behavior: 'allow' });
	expect(io.approve).not.toHaveBeenCalled();
});

it('shows its words, commands and edits, and none of what a subagent says', async () => {
	const { conversation, done, events, sessions, said, cwd } = await begin();
	const use = (id: string, name: string, input: object): object => ({ type: 'tool_use', id, name, input });
	const back = (id: string, content: unknown, is_error = false): object => ({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } });
	conversation.say(
		{ type: 'system', subtype: 'init', session_id: 'own-1' },
		starts,
		delta('One '),
		delta('two.'),
		delta('Inner', 'task-1'),
		{ type: 'assistant', parent_tool_use_id: null, message: { content: [use('b1', 'Bash', { command: 'npm test' }), use('e1', 'Edit', { file_path: 'src/a.ts' }), use('e2', 'Write', { file_path: 'b.ts' })] } },
		back('b1', [{ type: 'text', text: 'red' }], true),
		back('e1', 'ok'),
		back('e2', 'no', true),
		starts,
		delta('Three.'),
		result({ modelUsage: { opus: { inputTokens: 10, cacheCreationInputTokens: 5, cacheReadInputTokens: 100, outputTokens: 7 }, haiku: { inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 1 } }, total_cost_usd: 0.4 })
	);
	await expect(done).resolves.toBe('Fixed.');
	expect(sessions).toEqual(['own-1']);
	expect(said()).toBe('One two.\n\nThree.');
	expect(events.filter(({ type }) => type !== 'text-delta')).toEqual([
		{ type: 'command-start', commandId: 'b1', command: 'npm test' },
		{ type: 'tool-start', toolCallId: 'e1', toolName: 'Edit' },
		{ type: 'tool-start', toolCallId: 'e2', toolName: 'Write' },
		{ type: 'command-output', commandId: 'b1', delta: 'red' },
		{ type: 'command-end', commandId: 'b1', exitCode: 1, cancelled: false, truncated: false },
		{ type: 'tool-end', toolCallId: 'e1', toolName: 'Edit', isError: false, paths: [path.join(cwd, 'src', 'a.ts')] },
		{ type: 'tool-end', toolCallId: 'e2', toolName: 'Write', isError: true },
		{ type: 'usage', inputTokens: 116, outputTokens: 8, cachedTokens: 100, cost: 0.4 },
	]);
	expect(open!.io.reap).toHaveBeenCalledTimes(1);
});

describe('the end of a turn', () => {
	it('comes when Claude is idle and no workflow of it works', async () => {
		const { conversation, done } = await begin({ ultra: true });
		const tasks = (...list: string[]): object => ({ type: 'system', subtype: 'background_tasks_changed', tasks: list.map((task_type) => ({ task_type })) });
		conversation.say(state('running'), tasks('workflow', 'shell'), result({ result: 'Started.' }), state('idle'));
		await until(() => open!.events.some(({ type }) => type === 'usage'));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(conversation.closed).not.toHaveBeenCalled();
		conversation.say(state('running'), tasks('shell'), result({ result: 'All done.' }), state('running'), state('idle'));
		await expect(done).resolves.toBe('All done.');
		expect(conversation.options.tools).toContain('Workflow');
	});

	it('waits for a correction that came as Claude stopped, and takes none after it', async () => {
		const { conversation, done, steer } = await begin();
		conversation.say(state('running'));
		await new Promise((resolve) => setTimeout(resolve, 10));
		expect(steer('Use tabs')).toBe(true);
		await until(() => conversation.sent.length === 2);
		expect(conversation.sent[1].message.content).toBe('Use tabs');
		conversation.say(result({ result: 'One.' }), state('idle'));
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(conversation.closed).not.toHaveBeenCalled();
		conversation.say(state('running'), result({ result: 'Two.' }), state('idle'));
		await expect(done).resolves.toBe('Two.');
		expect(steer('Late')).toBe(false);
	});

	it.each([
		[result({ is_error: true, result: 'Credit balance is too low' }), 'Credit balance is too low'],
		[result({ subtype: 'error_during_execution', errors: ['One', 'Two'] }), 'One\nTwo'],
		[new Error('Claude Code returned an error result: No credit.'), /^No credit\.$/],
	])('is an error with the reason alone', async (message, reason) => {
		const { conversation, done } = await begin();
		conversation.say(message);
		await expect(done).rejects.toThrow(reason);
	});

	it('is a stop when the user stopped it', async () => {
		const { conversation, done, stop } = await begin();
		stop.abort();
		expect(conversation.options.abortController!.signal.aborted).toBe(true);
		conversation.say(result());
		await expect(done).rejects.toThrow('Claude');
	});
});

it('sends pictures and PDFs ahead of the text', async () => {
	const { conversation } = await begin({ files: [{ name: 'a.pdf', mimeType: 'application/pdf', base64: 'UERG' }, { name: 'b.png', mimeType: 'image/png', base64: 'UE5H' }] as never });
	expect(conversation.sent[0].message.content).toEqual([
		{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'UERG' } },
		{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'UE5H' } },
		{ type: 'text', text: 'Fix it' },
	]);
});

describe('signing in', () => {
	const install = (script: string) => {
		open = turn();
		mockProgram = path.join(open.root, 'claude');
		const log = path.join(open.root, 'log');
		writeFileSync(mockProgram, `#!/bin/sh\necho "$*|$CLAUDE_CONFIG_DIR|$ANTHROPIC_API_KEY$ANTHROPIC_AUTH_TOKEN$CLAUDE_CODE_OAUTH_TOKEN" >> '${log}'\n${script}\n`);
		chmodSync(mockProgram, 0o755);
		for (const key of KEYS) process.env[key] = 'from-the-shell';
		return { ...open, log };
	};
	const choose = (io: ReturnType<typeof turn>['io'], option: number, key = ''): void =>
		void io.ask.mockImplementation(async (request) => {
			const [{ options }] = (request as { questions: { options?: string[] }[] }).questions;
			return { approved: true, answers: { answer: options ? options[option] : key } };
		});
	afterEach(() => {
		mockProgram = '/opt/claude';
	});

	it('to an account is left to Claude, in the folder of the app and with no key of the shell', async () => {
		const { home, io, log } = install('');
		choose(io, 0);
		await expect(agent.login!(home, undefined, io)).resolves.toEqual({ configured: true, type: 'oauth', source: 'claude.ai' });
		await agent.logout!(home);
		expect(readFileSync(log, 'utf8')).toBe(`auth login --claudeai|${path.join(home, 'config')}|\nauth logout|${path.join(home, 'config')}|\n`);
	});

	it('that fails says why', async () => {
		const { home, io } = install('echo "Opening the browser" >&2; echo "Login was denied" >&2; exit 1');
		choose(io, 0);
		await expect(agent.login!(home, undefined, io)).rejects.toThrow(/^Login was denied$/);
	});

	it('with a key starts nothing and asks for it as a secret', async () => {
		const { home, io, log } = install('');
		choose(io, 1, 'sk-typed');
		await expect(agent.login!(home, undefined, io)).resolves.toEqual({ configured: true, type: 'api_key', source: 'anthropic', apiKey: 'sk-typed' });
		expect(io.ask).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ secret: true, provider: 'anthropic' })] }));
		expect(() => readFileSync(log)).toThrow();
	});

	it('is needed for the models of the app, not for those of the user in a terminal', async () => {
		const { home } = install('echo \'{"loggedIn": false}\'; exit 1');
		await expect(agent.catalog!(home)).resolves.toEqual({ models: [] });
		expect(mockConversations).toEqual([]);
		Object.assign(Conversation.prototype, { supportedModels: async () => [{ value: 'opus', displayName: 'Opus', supportsEffort: true, supportedEffortLevels: ['low', 'xhigh'] }] });
		await expect(agent.catalog!(home, undefined, true)).resolves.toEqual({ models: [{ id: 'opus', name: 'Opus', reasoning: true, contextWindow: 0, thinkingLevels: ['low', 'xhigh'], ultra: true }] });
		expect(mockConversations[0].options.env).toMatchObject({ ANTHROPIC_API_KEY: 'from-the-shell' });
		expect(mockConversations[0].sent).toEqual([]);
		expect(mockConversations[0].options.abortController!.signal.aborted).toBe(true);
	});
});
