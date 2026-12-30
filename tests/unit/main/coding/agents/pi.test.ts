import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';
import { turn, until } from './turn';

type Told = { type: string; [key: string]: unknown };
type Gate = (event: { toolName: string; input: unknown }) => Promise<{ block: boolean; reason: string } | undefined>;
interface Session {
	readonly options: { cwd: string; tools?: string[]; customTools: { name: string }[]; model?: { id: string } };
	readonly prompts: string[];
	readonly tell: (event: Told) => void;
	readonly end: () => void;
	readonly steer: jest.Mock;
	readonly abort: jest.Mock;
	readonly dispose: jest.Mock;
	isStreaming: boolean;
	waiting: string[];
	messages: object[];
}
let mockSessions: Session[] = [];
let mockGate: Gate;
let mockLoader: { extensionFactories: ((pi: object) => void)[]; noExtensions: boolean; noSkills: boolean; appendSystemPrompt?: string[]; agentsFilesOverride: (given: { agentsFiles: { path: string }[] }) => { agentsFiles: { path: string }[] } };
let mockAccounts = ['anthropic'];
const mockSettings = jest.fn();
const mockProgram = jest.fn<void, [string, string[], (error: Error | null, result?: { stdout: string }) => void]>();
jest.mock('node:child_process', () => ({ ...jest.requireActual('node:child_process'), execFile: (...args: Parameters<typeof mockProgram>) => mockProgram(...args) }));
const mockLogin = jest.fn(async (_id: string, _type: string, _interaction: { prompt: (prompt: object) => Promise<string> }) => undefined);
const mockUser = (id: string, content: string, parentId: string | null = null): object => ({ id, parentId, type: 'message', message: { role: 'user', content } });
const mockEntries: Record<string, object[]> = { b: [mockUser('a', 'Fix it'), mockUser('b', 'With tabs', 'a')], c: [mockUser('a', 'Fix it'), mockUser('c', 'With spaces', 'a')] };
const mockManager = {
	getSessionId: () => 'own-1',
	getEntry: (id: string) => Object.values(mockEntries).flat().find((entry) => (entry as { id: string }).id === id),
	getTree: () => [{ entry: mockEntries.b[0], children: [{ entry: mockEntries.b[1], children: [] }, { entry: mockEntries.c[1], children: [] }] }],
	getLeafId: () => 'b',
	getBranch: (id: string) => mockEntries[id],
	branchWithSummary: jest.fn(),
};
jest.mock(
	'@earendil-works/pi-coding-agent',
	() => ({
		createAgentSession: async (options: Session['options']) => {
			let heard: ((event: Told) => void) | undefined;
			let resolve: (() => void) | undefined;
			const session = {
				options,
				prompts: [] as string[],
				isStreaming: false,
				waiting: [] as string[],
				messages: [] as object[],
				steer: jest.fn(async () => undefined),
				abort: jest.fn(async () => resolve?.()),
				dispose: jest.fn(),
				subscribe: (listener: typeof heard) => (heard = listener),
				tell: (event: Told) => heard?.(event),
				end: () => resolve?.(),
				prompt: (text: string) => {
					session.prompts.push(text);
					return new Promise<void>((done) => (resolve = done));
				},
				sessionId: 'own-1',
				exportToHtml: jest.fn(async (file: string) => file),
				getUserMessagesForForking: () => [{ entryId: 'a', text: 'Fix it' }, { entryId: 'b', text: 'With tabs' }],
				clearQueue: () => ({ steering: session.waiting.splice(0), followUp: [] }),
				getLastAssistantText: () => 'Fixed.',
				getSessionStats: () => ({ tokens: { input: 5, output: 2, cacheRead: 3, cacheWrite: 1 }, cost: 0.1 }),
			};
			mockSessions.push(session);
			return { session };
		},
		DefaultResourceLoader: class {
			constructor(options: typeof mockLoader) {
				mockLoader = options;
				options.extensionFactories[0]({ on: (_name: string, gate: Gate) => (mockGate = gate) });
			}
			reload = async (): Promise<void> => undefined;
		},
		ModelRuntime: {
			create: async () => ({
				listCredentials: async () => mockAccounts.map((providerId) => ({ providerId })),
				getModel: (provider: string, id: string) => (provider === 'anthropic' && id === 'opus' ? { id } : undefined),
				getProviders: () => [{ id: 'openai', name: 'OpenAI', auth: { apiKey: { name: 'Key', login: true } } }, { id: 'local', name: 'Local', auth: {} }],
				getProvider: (id: string) => ({ id, name: 'OpenAI', auth: { apiKey: { name: 'Key', login: true } } }),
				login: mockLogin,
				settleCredentialWrites: async () => undefined,
			}),
		},
		SessionManager: { findById: () => undefined, create: () => mockManager },
		SettingsManager: { inMemory: (...args: unknown[]) => mockSettings(...args) },
	}),
	{ virtual: true }
);

import agent from '../../../../../src/main/coding/agents/pi';

let open: ReturnType<typeof turn> | undefined;

const begin = async (more: Partial<HostRun> = {}) => {
	open = turn(more);
	const { length } = mockSessions;
	const done = agent.run(open.run, open.io);
	done.catch(() => undefined);
	await until(() => mockSessions[length]?.prompts.length === 1);
	return { ...open, done, session: mockSessions.at(-1)! };
};

beforeEach(() => {
	mockSessions = [];
	mockAccounts = ['anthropic'];
});
afterEach(() => {
	for (const session of mockSessions) session.end();
	open?.clean();
});

it('runs no code and trusts no settings of the folder it works in', async () => {
	const { root, session } = await begin({ system: 'You are Ada.' });
	expect(mockSettings).toHaveBeenCalledWith({}, { projectTrusted: false });
	expect(mockLoader).toMatchObject({ noExtensions: true, noSkills: true, appendSystemPrompt: ['You are Ada.'] });
	expect(mockLoader.agentsFilesOverride({ agentsFiles: [{ path: '/work/AGENTS.md' }, { path: path.join(root, 'keys', 'AGENTS.md') }] })).toEqual({ agentsFiles: [{ path: '/work/AGENTS.md' }] });
	expect(session.options).not.toHaveProperty('tools');
});

describe('a tool it wants to use', () => {
	it('reads what is no secret and asks for the rest', async () => {
		const { io, root } = await begin();
		await expect(mockGate({ toolName: 'read', input: { path: 'a.ts' } })).resolves.toBeUndefined();
		await expect(mockGate({ toolName: 'read', input: { path: path.join(root, 'keys', 'openai') } })).resolves.toMatchObject({ block: true });
		await expect(mockGate({ toolName: 'grep', input: { pattern: 'sk-', path: root } })).resolves.toMatchObject({ block: true });
		expect(io.approve).not.toHaveBeenCalled();
		await expect(mockGate({ toolName: 'bash', input: { command: 'npm test' } })).resolves.toBeUndefined();
		io.approve.mockResolvedValue(false);
		await expect(mockGate({ toolName: 'edit', input: { path: 'a.ts' } })).resolves.toEqual({ block: true, reason: 'The user declined this.' });
		await mockGate({ toolName: 'write', input: { command: 'npm test', path: '../../.zshenv' } });
		await mockGate({ toolName: 'bash', input: { path: 'a.ts' } });
		expect(io.approve.mock.calls).toEqual([['bash', { command: 'npm test' }], ['edit', { command: 'a.ts' }], ['write', { command: '../../.zshenv' }], ['bash', { command: '{"path":"a.ts"}' }]]);
	});

	it('is refused unasked in an excluded folder and in a review', async () => {
		const { io } = await begin({ fullAccess: true, excluded: ['/work/private'] });
		for (const toolName of ['read', 'edit']) await expect(mockGate({ toolName, input: { path: '/work/private/a' } })).resolves.toMatchObject({ block: true });
		expect(io.approve).not.toHaveBeenCalled();
		const review = await begin({ readOnly: true });
		await expect(mockGate({ toolName: 'bash', input: { command: 'ls' } })).resolves.toMatchObject({ block: true });
		expect(review.io.approve).not.toHaveBeenCalled();
	});

	it('is one that reads or one of the app where nothing may change', async () => {
		const tools = { url: 'u', token: 't', list: [{ name: 'bot_message', description: '', inputSchema: { type: 'object' as const } }] };
		for (const more of [{ readOnly: true }, { plan: true, fullAccess: true }]) {
			const { session, io } = await begin({ ...more, tools });
			expect(session.options.tools).toEqual(['read', 'grep', 'find', 'ls', 'bot_message']);
			await expect(mockGate({ toolName: 'bot_message', input: { path: '/work' } })).resolves.toBeUndefined();
			expect(io.approve).not.toHaveBeenCalled();
		}
		expect(mockLoader.appendSystemPrompt![0]).toContain('PLAN MODE');
	});
});

it('shows its words, commands, edits and tokens', async () => {
	const { session, done, said, events, sessions, cwd } = await begin({ modelId: 'anthropic/opus' });
	expect(session.options.model).toEqual({ id: 'opus' });
	const words = (delta: string): Told => ({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta } });
	for (const event of [
		{ type: 'message_start' },
		words('On it.'),
		{ type: 'tool_execution_start', toolCallId: 'c1', toolName: 'bash', args: { command: 'npm test' } },
		{ type: 'tool_execution_end', toolCallId: 'c1', toolName: 'bash', isError: true, result: { content: [{ type: 'text', text: 'red' }] } },
		{ type: 'tool_execution_start', toolCallId: 'e1', toolName: 'edit', args: { path: 'a.ts' } },
		{ type: 'tool_execution_end', toolCallId: 'e1', toolName: 'edit', isError: false },
		{ type: 'message_start' },
		words('Fixed.'),
	])
		session.tell(event);
	session.end();
	await expect(done).resolves.toBe('Fixed.');
	expect(sessions).toEqual(['own-1']);
	expect(said()).toBe('On it.\n\nFixed.');
	expect(events.filter(({ type }) => type !== 'text-delta')).toEqual([
		{ type: 'command-start', commandId: 'c1', command: 'npm test' },
		{ type: 'command-output', commandId: 'c1', delta: 'red' },
		{ type: 'command-end', commandId: 'c1', exitCode: 1, cancelled: false, truncated: false },
		{ type: 'tool-start', toolCallId: 'e1', toolName: 'edit' },
		{ type: 'tool-end', toolCallId: 'e1', toolName: 'edit', isError: false, paths: [path.join(cwd, 'a.ts')] },
		{ type: 'usage', inputTokens: 9, outputTokens: 2, cachedTokens: 3, cost: 0.1 },
	]);
	expect(session.dispose).toHaveBeenCalledTimes(1);
});

it('takes corrections into the running turn, and those that missed it into the next', async () => {
	const { session, done, steer } = await begin();
	expect(steer('Before')).toBe(true);
	session.isStreaming = true;
	steer('During');
	expect(session.steer.mock.calls).toEqual([['During']]);
	session.steer.mockRejectedValueOnce(new Error('not streaming'));
	steer('Missed');
	session.waiting.push('Queued');
	session.end();
	await until(() => session.prompts.length === 2);
	expect(session.prompts[1].split('\n\n').sort()).toEqual(['Before', 'Missed', 'Queued']);
	session.end();
	await done;
	expect(steer('Late')).toBe(false);
});

it('ends with the reason, a stop with none of it, and starts with no account or model that is gone', async () => {
	const failed = await begin();
	failed.session.messages.push({ role: 'assistant', stopReason: 'error', errorMessage: 'No credit.' });
	failed.session.end();
	await expect(failed.done).rejects.toThrow('No credit.');
	failed.clean();
	const stopped = await begin();
	stopped.stop.abort();
	await expect(stopped.done).rejects.toThrow('Pi');
	expect(stopped.session.abort).toHaveBeenCalledTimes(1);
	expect(stopped.session.prompts).toHaveLength(1);
	const { length } = mockSessions;
	await expect(agent.run({ ...stopped.run, modelId: 'anthropic/gone' }, stopped.io)).rejects.toThrow('anthropic/gone');
	mockAccounts = [];
	await expect(agent.run(stopped.run, stopped.io)).rejects.toThrow('Pi');
	expect(mockSessions).toHaveLength(length);
});

describe('its commands', () => {
	const command = async (input: string, more: Partial<HostRun> = {}, approved = true) => {
		open = turn({ input, ...more });
		open.io.approve.mockResolvedValue(approved);
		const { length } = mockSessions;
		const reply = await agent.run(open.run, open.io);
		const session = mockSessions[length] as Session & { exportToHtml: jest.Mock };
		expect(session.prompts).toEqual([]);
		return { ...open, reply, session };
	};

	it('go back to an earlier message or another branch, in the session it keeps', async () => {
		expect((await command('/fork')).reply).toContain('2. With tabs');
		expect((await command('/tree')).reply).toMatch(/1\. .*With tabs.*\n2\. With spaces/);
		await command('/tree 1');
		expect(mockManager.branchWithSummary).not.toHaveBeenCalled();
		await command('/fork 2');
		await command('/tree 2');
		expect(mockManager.branchWithSummary.mock.calls).toEqual([['a', expect.stringContaining('left another branch')], ['c', expect.stringContaining('left another branch')]]);
		await expect(command('/fork 3')).rejects.toThrow('3');
		await expect(command('/tree 3')).rejects.toThrow('3');
	});

	it('share a session only as a secret gist, and leave no copy', async () => {
		mockProgram.mockImplementation((_file, _args, done) => done(null, { stdout: 'https://gist.github.com/ada/abc123\n' }));
		const { reply, session } = await command('/share');
		const [[file]] = session.exportToHtml.mock.calls;
		expect(mockProgram.mock.calls).toEqual([['gh', ['gist', 'create', '--public=false', file], expect.any(Function)]]);
		expect(reply).toContain('https://pi.dev/session/#abc123');
		expect(existsSync(path.dirname(file))).toBe(false);
		mockProgram.mockImplementation((_file, _args, done) => done(Object.assign(new Error('exit 1'), { stderr: 'Not signed in' })));
		await expect(command('/share')).rejects.toThrow('Not signed in');
	});

	it('share nothing without a yes, and do not even ask where nothing may change', async () => {
		mockProgram.mockImplementation((_file, _args, done) => done(null, { stdout: 'https://gist.github.com/ada/abc123\n' }));
		const { reply, session, io } = await command('/share', {}, false);
		expect(reply).toBe('The session was not shared.');
		expect(io.approve.mock.calls).toEqual([['share', expect.objectContaining({ command: expect.stringContaining('gh gist create --public=false') })]]);
		expect(session.exportToHtml).not.toHaveBeenCalled();
		for (const more of [{ readOnly: true }, { plan: true, fullAccess: true }]) expect((await command('/share', more)).io.approve).not.toHaveBeenCalled();
		expect(mockProgram).not.toHaveBeenCalled();
		expect((await command('/share', { plan: true })).io.approve).toHaveBeenCalledTimes(1);
		expect(mockProgram).toHaveBeenCalledTimes(1);
	});

	it('leave a message sent while one waits for the answer to the next turn', async () => {
		open = turn({ input: '/share' });
		const { steer, io, run } = open;
		io.approve.mockImplementation(async () => {
			expect(steer('Wait')).toBe(false);
			return false;
		});
		await agent.run(run, io);
		expect(io.approve).toHaveBeenCalledTimes(1);
	});
});

it('asks for the key of a provider as a secret, and signs in to none when the user closes the question', async () => {
	open = turn();
	open.io.ask.mockImplementation(async (request) => {
		const [{ options }] = (request as { questions: { options?: string[] }[] }).questions;
		if (options) expect(options).toEqual(['OpenAI']);
		return { approved: true, answers: { answer: options ? 'OpenAI' : 'sk-typed' } };
	});
	await expect(agent.login!(open.home, undefined, open.io)).resolves.toEqual({ configured: true, type: 'api_key', source: 'openai' });
	const [[id, type, interaction]] = mockLogin.mock.calls;
	expect([id, type]).toEqual(['openai', 'api_key']);
	await expect(interaction.prompt({ type: 'secret', message: 'Key' })).resolves.toBe('sk-typed');
	expect(open.io.ask).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ secret: true, provider: 'openai' })] }));
	open.io.ask.mockResolvedValue({ approved: false });
	await expect(agent.login!(open.home, undefined, open.io)).rejects.toThrow();
	expect(mockLogin).toHaveBeenCalledTimes(1);
});

it('deletes the file of its session and no other', async () => {
	open = turn();
	const folder = path.join(open.home, 'sessions');
	mkdirSync(folder, { recursive: true });
	for (const name of ['2026_own-1.jsonl', '2026_own-11.jsonl', '2026_own-2.jsonl']) writeFileSync(path.join(folder, name), '');
	await agent.deleteSession!(open.home, 'own-1');
	expect(['2026_own-1.jsonl', '2026_own-11.jsonl', '2026_own-2.jsonl'].map((name) => existsSync(path.join(folder, name)))).toEqual([false, true, true]);
});
