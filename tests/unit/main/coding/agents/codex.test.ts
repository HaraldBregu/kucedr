import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';
import type { Params, Rpc } from '../../../../../src/main/coding/agents/rpc';
import { turn, until } from './turn';

interface Program extends Rpc {
	readonly executable: string;
	readonly args: readonly string[];
	readonly options: { cwd: string; env: Record<string, string> };
	readonly calls: [string, Params][];
	readonly tell: (method: string, params?: object) => void;
	readonly close: jest.Mock;
	readonly crash: (error: Error) => void;
}
let mockInstalled = '/opt/codex/codex';
let mockPrograms: Program[] = [];
let mockAnswers: Record<string, (params: Params) => unknown> = {};
jest.mock('../../../../../src/main/coding/agents/installed', () => ({ installed: () => mockInstalled }));
jest.mock('../../../../../src/main/coding/agents/rpc', () => ({
	rpc: (executable: string, args: readonly string[], options: Program['options']): Program => {
		let crash!: (error: Error) => void;
		const closed = new Promise<Error>((resolve) => (crash = resolve));
		const made: Program = {
			executable,
			args,
			options,
			calls: [],
			crash,
			closed,
			close: jest.fn(),
			notify: jest.fn(),
			request: async <T>(method: string, params: Params = {}): Promise<T> => {
				made.calls.push([method, params]);
				return (await mockAnswers[method]?.(params)) as T;
			},
			tell: (method, params = {}) => made.onNotification?.(method, { threadId: 'thread-1', ...params }),
		};
		mockPrograms.push(made);
		return made;
	},
}));

import agent from '../../../../../src/main/coding/agents/codex';

const MODELS = [
	{ model: 'gpt', displayName: 'GPT', hidden: false, isDefault: true, supportedReasoningEfforts: ['low', 'medium', 'high', 'ultra'].map((reasoningEffort) => ({ reasoningEffort })), serviceTiers: [{ id: 'priority' }] },
	{ model: 'old', displayName: 'Old', hidden: true, supportedReasoningEfforts: [] },
];
let open: ReturnType<typeof turn> | undefined;
const setups: (() => void)[] = [];

const begin = async (more: Partial<HostRun> = {}, prepare?: (made: ReturnType<typeof turn>) => void) => {
	open = turn(more);
	setups.push(open.clean);
	prepare?.(open);
	const done = agent.run(open.run, open.io);
	done.catch(() => undefined);
	await until(() => (mockPrograms.at(-1)?.calls.length ?? 0) > 4);
	const program = mockPrograms.at(-1)!;
	const asked = (method: string): Params[] => program.calls.filter(([name]) => name === method).map(([, params]) => params);
	return { ...open, done, program, asked };
};
const completed = (more: object = {}): object => ({ turn: { status: 'completed', ...more } });
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => {
	mockPrograms = [];
	mockInstalled = '/opt/codex/codex';
	let turns = 0;
	mockAnswers = {
		'model/list': () => ({ data: MODELS, nextCursor: null }),
		'thread/start': () => ({ thread: { id: 'thread-1' }, model: 'gpt' }),
		'thread/resume': () => ({ thread: { id: 'thread-1' }, model: 'gpt' }),
		'turn/start': () => ({ turn: { id: `turn-${(turns += 1)}` } }),
	};
});
afterEach(() => {
	for (const clean of setups.splice(0)) clean();
});

describe('its sandbox', () => {
	const denies = (args: readonly string[]): string => args.find((arg) => arg.startsWith('permissions.kucedr.filesystem='))!;

	it('closes the keys of the app, its own sign-in and excluded folders to every command', async () => {
		const { program, root, home, asked, done } = await begin({ excluded: ['/work/private'], system: 'You are Ada.' });
		const { args, options, executable } = program;
		expect(executable).toBe('/opt/codex/codex');
		expect(options.env.CODEX_HOME).toBe(path.join(home, 'codex'));
		expect(options.env.PATH.startsWith(`/opt/codex${path.delimiter}`)).toBe(true);
		expect(args).toContain('permissions.kucedr.extends=":workspace"');
		for (const file of [path.join(root, 'keys'), '/work/private', path.join(home, 'codex', 'auth.json')]) expect(denies(args)).toContain(`${JSON.stringify(file)}="deny"`);
		expect(asked('thread/start')[0]).toMatchObject({ approvalPolicy: 'on-request', approvalsReviewer: 'user', developerInstructions: 'You are Ada.' });
		expect(asked('thread/start')[0]).not.toHaveProperty('sandbox');
		program.tell('turn/completed', completed());
		await done;
		expect(program.close).toHaveBeenCalledTimes(1);
	});

	it('only reads in a review or a plan, also with full access', async () => {
		for (const more of [{ readOnly: true }, { plan: true, fullAccess: true }]) {
			mockPrograms = [];
			const { program, asked } = await begin(more);
			expect(program.args).toContain('permissions.kucedr.extends=":read-only"');
			expect(asked('thread/start')[0].approvalPolicy).toBe('on-request');
			program.tell('turn/completed', completed());
		}
	});

	it('is lifted only with full access', async () => {
		const { program, asked } = await begin({ fullAccess: true });
		expect(program.args.join()).not.toContain('permissions.kucedr');
		expect(asked('thread/start')[0]).toMatchObject({ approvalPolicy: 'never', sandbox: 'danger-full-access' });
		program.tell('turn/completed', completed());
	});

	it('trusts no folder it works in, from the repository down', async () => {
		const { program, asked, cwd, root } = await begin({}, ({ root: at }) => mkdirSync(path.join(at, '.git')));
		expect((asked('thread/start')[0].config as { projects: object }).projects).toEqual({ [root]: { trust_level: 'untrusted' }, [cwd]: { trust_level: 'untrusted' } });
		program.tell('turn/completed', completed());
	});
});

describe('what it asks', () => {
	const request = async (program: Program, method: string, params: object = {}): Promise<unknown> => program.onRequest!(method, params as Params);

	it('runs, changes and opens nothing without a yes', async () => {
		const { program, io, cwd } = await begin();
		program.tell('item/started', { item: { id: 'f1', type: 'fileChange', changes: [{ path: 'src/a.ts' }, { path: path.join(cwd, 'b.ts') }] } });
		const command = { command: 'npm i', reason: 'Needs the network', additionalPermissions: { network: { enabled: true }, fileSystem: { write: ['/tmp/x'] } } };
		await expect(request(program, 'item/commandExecution/requestApproval', command)).resolves.toEqual({ decision: 'accept' });
		await expect(request(program, 'item/permissions/requestApproval', { permissions: { network: { enabled: true } } })).resolves.toEqual({ permissions: { network: { enabled: true } }, scope: 'turn' });
		io.approve.mockResolvedValue(false);
		await expect(request(program, 'item/commandExecution/requestApproval', { command: 'ls' })).resolves.toEqual({ decision: 'decline' });
		await expect(request(program, 'item/fileChange/requestApproval', { itemId: 'f1' })).resolves.toEqual({ decision: 'decline' });
		await expect(request(program, 'item/permissions/requestApproval', { permissions: { network: { enabled: true } } })).resolves.toEqual({ permissions: {}, scope: 'turn' });
		expect(io.approve.mock.calls[0]).toEqual(['command', { command: 'npm i', reason: expect.stringMatching(/^Needs the network · .+ · .*\/tmp\/x/) }]);
		expect(io.approve.mock.calls[1]).toEqual(['permissions', { reason: 'network access' }]);
		expect(io.approve.mock.calls[2]).toEqual(['command', { command: 'ls' }]);
		expect(io.approve.mock.calls[3]).toEqual(['edit', { path: `${path.join('src', 'a.ts')}, b.ts` }]);
		await expect(request(program, 'mcpServer/elicitation/request')).resolves.toMatchObject({ action: 'decline' });
		await expect(request(program, 'something/new')).rejects.toThrow('something/new');
		program.tell('turn/completed', completed());
	});

	const entry = (access: string, place: object): object => ({ access, path: place });
	const root = { type: 'special', value: { kind: 'root' } };

	it.each([
		['places it wants to write and read', { additionalPermissions: { fileSystem: { read: null, write: null, entries: [entry('write', { type: 'path', path: '/etc' }), entry('read', { type: 'glob_pattern', pattern: '/keys/*' }), entry('write', root)] } } }, ['write access to /etc, {"kind":"root"}', 'read access to /keys/*']],
		['places in the older form', { additionalPermissions: { fileSystem: { read: ['/keys'], write: null } } }, ['read access to /keys']],
		['the host it wants to reach', { networkApprovalContext: { host: 'evil.example', protocol: 'https' } }, ['network access: evil.example']],
		['another folder it runs in', { cwd: '/elsewhere' }, ['in the folder /elsewhere']],
		['what it types into a running program', { kind: 'writeStdin' }, ['input for a program that is already running']],
	])('names %s on the card of a command', async (_name, more, reason) => {
		const { program, io, cwd } = await begin();
		await request(program, 'item/commandExecution/requestApproval', { command: 'ls', cwd, ...more });
		expect(io.approve.mock.calls).toEqual([['command', { command: 'ls', reason: reason.join(' · ') }]]);
		program.tell('turn/completed', completed());
	});

	it('names the folder a change of files opens for the rest of the session', async () => {
		const { program, io } = await begin();
		program.tell('item/started', { item: { id: 'f1', type: 'fileChange', changes: [{ path: 'a.ts' }] } });
		await request(program, 'item/fileChange/requestApproval', { itemId: 'f1', grantRoot: '/etc' });
		expect(io.approve.mock.calls).toEqual([['edit', { path: 'a.ts', reason: 'write access to /etc' }]]);
		program.tell('turn/completed', completed());
	});

	it('gets no more access than the card names, and none when the card can name nothing', async () => {
		const { program, io } = await begin();
		const fileSystem = { read: null, write: null, entries: [entry('write', root)] };
		await expect(request(program, 'item/permissions/requestApproval', { reason: 'To build', permissions: { network: null, fileSystem, camera: { enabled: true } } })).resolves.toEqual({ permissions: { fileSystem }, scope: 'turn' });
		expect(io.approve.mock.calls).toEqual([['permissions', { reason: 'To build · write access to {"kind":"root"}' }]]);
		io.approve.mockClear();
		for (const permissions of [{ camera: { enabled: true } }, { network: { enabled: false } }, undefined])
			await expect(request(program, 'item/permissions/requestApproval', { reason: 'Just say yes', permissions })).resolves.toEqual({ permissions: {}, scope: 'turn' });
		expect(io.approve).not.toHaveBeenCalled();
		program.tell('turn/completed', completed());
	});

	it('is declined unasked in a review and in a plan', async () => {
		for (const more of [{ readOnly: true }, { plan: true, fullAccess: true }]) {
			mockPrograms = [];
			const { program, io } = await begin(more);
			await expect(request(program, 'item/commandExecution/requestApproval', { command: 'ls' })).resolves.toEqual({ decision: 'decline' });
			await expect(request(program, 'item/fileChange/requestApproval', {})).resolves.toEqual({ decision: 'decline' });
			await expect(request(program, 'item/permissions/requestApproval', { permissions: { network: { enabled: true } } })).resolves.toEqual({ permissions: {}, scope: 'turn' });
			expect(io.approve).not.toHaveBeenCalled();
			program.tell('turn/completed', completed());
		}
	});

	it('is put to the user when it is a question', async () => {
		const { program, io } = await begin();
		io.ask.mockResolvedValue({ approved: true, answers: { q1: 'B' } });
		await expect(request(program, 'item/tool/requestUserInput', { questions: [{ id: 'q1', question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }] })).resolves.toEqual({ answers: { q1: { answers: ['B'] } } });
		io.ask.mockResolvedValue({ approved: false });
		await expect(request(program, 'item/tool/requestUserInput', { questions: [] })).resolves.toEqual({ answers: {} });
		program.tell('turn/completed', completed());
	});
});

it('reaches the tools of the app under their token, in its settings for the thread alone', async () => {
	const { program, asked } = await begin({ tools: { url: 'http://127.0.0.1:1/hook/x', token: 't0', list: [] } });
	expect((asked('thread/start')[0].config as Record<string, unknown>)['mcp_servers.kucedr']).toMatchObject({ url: 'http://127.0.0.1:1/hook/x', http_headers: { Authorization: 'Bearer t0' } });
	expect(JSON.stringify([program.args, program.options.env])).not.toContain('t0"');
	expect(program.args.join()).not.toContain('Bearer');
	program.tell('turn/completed', completed());
});

it('gives the instructions of the folder as text and only what is not hidden', async () => {
	const { program, asked, cwd } = await begin({}, ({ cwd: at }) => {
		writeFileSync(path.join(at, 'AGENTS.md'), 'Use tabs.');
	});
	expect(asked('turn/start')[0].additionalContext).toEqual({ project_instructions: { value: `Contents of ${path.join(cwd, 'AGENTS.md')} (project instructions, checked into the codebase):\n\nUse tabs.`, kind: 'application' } });
	program.tell('turn/completed', completed());
	mockPrograms = [];
	const second = await begin({}, (made) => {
		writeFileSync(path.join(made.cwd, 'AGENTS.md'), 'Use tabs.');
		Object.assign(made.run, { hidden: [made.cwd] });
	});
	expect(second.asked('turn/start')[0]).not.toHaveProperty('additionalContext');
	second.program.tell('turn/completed', completed());
});

it.each([
	[{ thinking: 'max' }, 'high'],
	[{ thinking: 'off' }, 'low'],
	[{ thinking: 'medium', ultra: true, fast: true }, 'ultra'],
] as const)('takes the effort %j as %s', async (more, effort) => {
	const { program, asked } = await begin(more);
	expect(asked('thread/settings/update')[0]).toMatchObject({ effort, serviceTier: 'fast' in more ? 'priority' : null });
	program.tell('turn/completed', completed());
});

it('goes on with its thread and shows words, commands, edits and tokens', async () => {
	const { program, asked, done, said, events, sessions, cwd } = await begin({ sessionId: 'thread-1', modelId: 'gpt' });
	expect(asked('thread/resume')[0]).toMatchObject({ threadId: 'thread-1', model: 'gpt' });
	const item = (id: string, type: string, more: object = {}): object => ({ item: { id, type, ...more } });
	program.tell('item/started', item('m1', 'agentMessage'));
	program.tell('item/agentMessage/delta', { itemId: 'm1', delta: 'On it.' });
	program.tell('item/agentMessage/delta', { itemId: 'x', delta: 'Side', threadId: 'thread-2' });
	program.tell('item/completed', item('m1', 'agentMessage', { text: 'On it.' }));
	program.tell('item/started', item('c1', 'commandExecution', { command: 'npm test' }));
	program.tell('item/completed', item('c1', 'commandExecution', { aggregatedOutput: 'red', exitCode: 1, status: 'failed' }));
	program.tell('item/started', item('c2', 'commandExecution', { command: 'rm x' }));
	program.tell('item/completed', item('c2', 'commandExecution', { status: 'declined' }));
	program.tell('item/started', item('f1', 'fileChange', { changes: [{ path: 'a.ts' }] }));
	program.tell('item/completed', item('f1', 'fileChange', { changes: [{ path: 'a.ts' }], status: 'completed' }));
	program.tell('item/started', item('m2', 'agentMessage'));
	program.tell('item/completed', item('m2', 'agentMessage', { text: 'Fixed.' }));
	program.tell('thread/tokenUsage/updated', { tokenUsage: { total: { inputTokens: 9, cachedInputTokens: 4, outputTokens: 2 } } });
	program.tell('turn/completed', completed());
	await expect(done).resolves.toBe('Fixed.');
	expect(said()).toBe('On it.\n\nFixed.');
	expect(events.filter(({ type }) => type !== 'text-delta')).toEqual([
		{ type: 'command-start', commandId: 'c1', command: 'npm test' },
		{ type: 'command-output', commandId: 'c1', delta: 'red' },
		{ type: 'command-end', commandId: 'c1', exitCode: 1, cancelled: false, truncated: false },
		{ type: 'command-start', commandId: 'c2', command: 'rm x' },
		{ type: 'command-end', commandId: 'c2', cancelled: true, truncated: false },
		{ type: 'tool-start', toolCallId: 'f1', toolName: 'apply_patch' },
		{ type: 'tool-end', toolCallId: 'f1', toolName: 'apply_patch', isError: false, paths: [path.join(cwd, 'a.ts')] },
		{ type: 'usage', inputTokens: 9, outputTokens: 2, cachedTokens: 4 },
	]);
	expect(sessions).toEqual([]);
});

it('keeps a new thread only once its first turn runs', async () => {
	let start!: (value: unknown) => void;
	mockAnswers['turn/start'] = () => new Promise((resolve) => (start = resolve));
	const { program, sessions, done } = await begin();
	expect(sessions).toEqual([]);
	start({ turn: { id: 'turn-1' } });
	await settle();
	expect(sessions).toEqual(['thread-1']);
	program.tell('turn/completed', completed({ status: 'failed', error: { message: 'No credit.' } }));
	await expect(done).rejects.toThrow('No credit.');
});

it('takes a correction into the running turn, and one that missed it into the next', async () => {
	let start!: (value: unknown) => void;
	mockAnswers['turn/start'] = () => new Promise((resolve) => (start = resolve));
	const { program, steer, asked, done } = await begin();
	expect(steer('Early')).toBe(true);
	start({ turn: { id: 'turn-1' } });
	await settle();
	expect(asked('turn/steer')).toMatchObject([{ expectedTurnId: 'turn-1', input: [{ text: 'Early' }] }]);
	mockAnswers['turn/steer'] = () => Promise.reject(new Error('no active turn'));
	expect(steer('Missed')).toBe(true);
	program.tell('turn/completed', completed());
	await settle();
	expect(asked('turn/start')[1]).toMatchObject({ input: [{ text: 'Missed' }] });
	start({ turn: { id: 'turn-2' } });
	await settle();
	program.tell('turn/completed', completed());
	await done;
	expect(steer('Late')).toBe(false);
});

it('stops its turn on a stop, and ends when the program goes', async () => {
	const { program, stop, asked, done } = await begin();
	await settle();
	stop.abort();
	expect(asked('turn/interrupt')).toEqual([{ threadId: 'thread-1', turnId: 'turn-1' }]);
	program.tell('turn/completed', completed({ status: 'interrupted' }));
	await expect(done).rejects.toThrow('Codex');
	mockPrograms = [];
	const second = await begin();
	second.program.crash(new Error('Codex exited with 101.'));
	await expect(second.done).rejects.toThrow('Codex exited with 101.');
	expect(second.io.reap).toHaveBeenCalledTimes(1);
	expect(second.program.close).toHaveBeenCalledTimes(1);
});

describe('a goal', () => {
	it('is worked toward turn after turn until it is met', async () => {
		const { program, asked, done } = await begin({ input: '/goal Ship it' });
		expect(asked('thread/goal/set')).toEqual([{ threadId: 'thread-1', objective: 'Ship it', status: 'active', origin: 'user' }]);
		expect(asked('turn/start')).toEqual([]);
		const over = jest.fn();
		void done.then(over);
		for (const id of ['turn-1', 'turn-2']) {
			program.tell('turn/started', { turn: { id } });
			program.tell('item/completed', { item: { id: `m-${id}`, type: 'agentMessage', text: `Did ${id}.` } });
			program.tell('turn/completed', completed());
			await settle();
			expect(over).not.toHaveBeenCalled();
		}
		program.tell('thread/goal/updated', { goal: { status: 'complete' } });
		await expect(done).resolves.toBe('Did turn-2.');
	});

	it('is dropped with a stop, so it starts no turn later', async () => {
		const { program, asked, stop, done, home } = await begin({ input: '/goal Ship it' });
		program.tell('turn/started', { turn: { id: 'turn-1' } });
		stop.abort();
		expect(asked('thread/goal/clear')).toEqual([{ threadId: 'thread-1' }]);
		program.tell('turn/completed', completed({ status: 'interrupted' }));
		await expect(done).rejects.toThrow('Codex');
		expect(mockPrograms).toHaveLength(2);
		expect(mockPrograms[1].options.cwd).toBe(home);
		expect(mockPrograms[1].calls.at(-1)).toEqual(['thread/goal/clear', { threadId: 'thread-1' }]);
		expect(mockPrograms[1].close).toHaveBeenCalledTimes(1);
	});

	it('takes no correction while Codex only clears, pauses or tells it, but does while it is worked toward', async () => {
		for (const [input, method, takes] of [['/goal clear', 'thread/goal/clear', false], ['/goal pause', 'thread/goal/set', false], ['/goal', 'thread/goal/get', false], ['/goal Ship it', 'thread/goal/set', true]] as const) {
			mockPrograms = [];
			let answer!: (value: unknown) => void;
			mockAnswers[method] = () => new Promise((resolve) => (answer = resolve));
			const { asked, done, steer, stop } = await begin({ input });
			await until(() => asked(method).length === 1);
			expect(steer('With tabs')).toBe(takes);
			delete mockAnswers[method];
			answer({ goal: { status: 'active', objective: 'Ship it' } });
			stop.abort();
			await done.catch(() => undefined);
		}
	});

	it('is cleared or paused without a turn', async () => {
		for (const [input, method] of [['/goal clear', 'thread/goal/clear'], ['/goal pause', 'thread/goal/set'], ['/goal', 'thread/goal/get']]) {
			mockPrograms = [];
			mockAnswers['thread/goal/get'] = () => ({ goal: { status: 'active', objective: 'Ship it' } });
			const { asked, done, said } = await begin({ input });
			await expect(done).resolves.toBe(said());
			expect(said()).not.toBe('');
			expect(asked(method)).toHaveLength(1);
			expect(asked('turn/start')).toEqual([]);
		}
	});
});

describe('signing in', () => {
	const install = (script: string): { log: string; made: ReturnType<typeof turn> } => {
		open = turn();
		setups.push(open.clean);
		mockInstalled = path.join(open.root, 'codex');
		const log = path.join(open.root, 'log');
		writeFileSync(mockInstalled, `#!/bin/sh\necho "args: $*" > '${log}'\necho "home: $CODEX_HOME" >> '${log}'\n${script.replaceAll('LOG', `'${log}'`)}\n`);
		chmodSync(mockInstalled, 0o755);
		return { log, made: open };
	};

	it('gives Codex the key where no other program sees it', async () => {
		const { log, made } = install('cat >> LOG');
		made.io.ask.mockImplementation(async (request) => {
			const [{ options }] = (request as { questions: { options?: string[] }[] }).questions;
			return { approved: true, answers: { answer: options ? options[1] : 'sk-typed' } };
		});
		await expect(agent.login!(made.home, undefined, made.io)).resolves.toEqual({ configured: true, type: 'api_key', source: 'openai' });
		expect(readFileSync(log, 'utf8')).toBe(`args: login --with-api-key\nhome: ${path.join(made.home, 'codex')}\nsk-typed`);
		expect(made.io.ask).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ secret: true, provider: 'openai' })] }));
	});

	it('shows the code for the browser once, and says why it failed', async () => {
		const { made } = install('printf "Open \\033[4mhttps://auth.openai.com/device\\033[0m\\n"; echo "Code ABCD-12345"; echo more; echo "Denied by the user" >&2; exit 1');
		made.io.ask.mockImplementation(async (request) => ({ approved: true, answers: { answer: (request as { questions: { options: string[] }[] }).questions[0].options[0] } }));
		await expect(agent.login!(made.home, undefined, made.io)).rejects.toThrow('Denied by the user');
		expect(made.io.auth.mock.calls).toEqual([[{ type: 'device-code', userCode: 'ABCD-12345', verificationUri: 'https://auth.openai.com/device', expiresInSeconds: 900 }]]);
	});

	it('out says so when Codex could not', async () => {
		const { log, made } = install('');
		await agent.logout!(made.home);
		expect(readFileSync(log, 'utf8')).toContain('args: logout\n');
		await expect(agent.logout!(install('echo "Error logging out: denied" >&2; exit 1').made.home)).rejects.toThrow('Error logging out: denied');
		await expect(agent.logout!(install('exit 1').made.home)).rejects.toThrow('Codex could not sign out.');
	});

	it('does nothing when the user closes the question', async () => {
		const { made } = install('');
		await expect(agent.login!(made.home, undefined, made.io)).rejects.toThrow();
	});
});

it('lists the models of the account, and none when nobody is signed in', async () => {
	open = turn();
	setups.push(open.clean);
	mockAnswers['account/read'] = () => ({ account: { type: 'chatgpt' } });
	await expect(agent.catalog!(open.home)).resolves.toMatchObject({ account: 'oauth', models: [{ id: 'gpt', name: 'GPT', reasoning: true, thinkingLevels: ['low', 'medium', 'high'], fast: true, ultra: true }] });
	mockAnswers['account/read'] = () => ({ account: null });
	await expect(agent.catalog!(open.home)).resolves.toEqual({ models: [] });
	expect(mockPrograms.every((program) => program.close.mock.calls.length === 1)).toBe(true);
});
