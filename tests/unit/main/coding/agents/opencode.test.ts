import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';
import { turn, until } from './turn';

type Said = { type: string; properties?: object };
interface Client {
	readonly settings: { baseUrl: string; directory: string; headers: { Authorization: string } };
	readonly session: Record<'create' | 'update' | 'promptAsync' | 'abort' | 'get' | 'delete', jest.Mock>;
	readonly permission: { reply: jest.Mock };
	readonly question: { reply: jest.Mock };
	readonly mcp: { add: jest.Mock };
	readonly auth: { set: jest.Mock; remove: jest.Mock };
	readonly say: (...events: Said[]) => void;
}
let mockProgram = '';
let mockClients: Client[] = [];
let mockAgents: object[] = [];
const mockProviders = {
	connected: ['openai'],
	default: { openai: 'gpt' },
	all: [{ id: 'openai', name: 'OpenAI', models: { gpt: { id: 'gpt', name: 'GPT', status: 'active', capabilities: { reasoning: true }, limit: { context: 100 }, variants: { low: {}, high: {} } } } }, { id: 'other', name: 'Other', models: {} }],
};
jest.mock('node:child_process', () => {
	const actual = jest.requireActual('node:child_process');
	return { ...actual, spawn: jest.fn(actual.spawn) };
});
jest.mock('../../../../../src/main/coding/agents/installed', () => ({ installed: () => mockProgram }));
jest.mock(
	'@opencode-ai/sdk/v2',
	() => ({
		createOpencodeClient: (settings: Client['settings']) => {
			const queue: Said[] = [{ type: 'server.connected' }];
			let wake: (() => void) | undefined;
			const answer = (data: unknown): jest.Mock => jest.fn(async () => ({ data }));
			const made = {
				settings,
				app: { agents: answer(mockAgents) },
				mcp: { add: answer({}) },
				config: { get: answer({ model: undefined }) },
				provider: { list: answer(mockProviders), auth: answer({}) },
				auth: { set: answer(true), remove: answer(true) },
				permission: { reply: answer(true) },
				question: { reply: answer(true) },
				session: {
					create: answer({ id: 'ses-1' }),
					update: answer({ id: 'ses-1' }),
					promptAsync: answer(undefined),
					abort: answer(true),
					get: answer({ id: 'ses-1' }),
					delete: answer(true),
				},
				event: {
					subscribe: async (_query: undefined, { signal }: { signal: AbortSignal }) => ({
						stream: (async function* () {
							signal.addEventListener('abort', () => wake?.());
							while (!signal.aborted) {
								const next = queue.shift();
								if (next) yield next;
								else await new Promise<void>((resolve) => (wake = resolve));
							}
						})(),
					}),
				},
				say: (...events: Said[]) => {
					queue.push(...events);
					wake?.();
				},
			};
			mockClients.push(made as unknown as Client);
			return made;
		},
	}),
	{ virtual: true }
);

import agent from '../../../../../src/main/coding/agents/opencode';

let open: ReturnType<typeof turn> | undefined;

const install = (serve = 'echo "opencode server listening on http://127.0.0.1:9"; exec sleep 60', version = '1.19.0'): string => {
	mockProgram = path.join(open!.root, 'opencode');
	const log = path.join(open!.root, 'log');
	writeFileSync(mockProgram, `#!/bin/sh\nif [ "$1" = --version ]; then echo ${version}; exit 0; fi\necho $$ >> '${log}.pids'\necho "$@" > '${log}.args'\nenv > '${log}'\n${serve}\n`);
	chmodSync(mockProgram, 0o755);
	return log;
};
const begin = async (more: Partial<HostRun> = {}, prepare?: (made: ReturnType<typeof turn>) => void) => {
	open = turn(more);
	const log = install();
	prepare?.(open);
	const done = agent.run(open.run, open.io);
	done.catch(() => undefined);
	await until(() => mockClients.at(-1)?.session.promptAsync.mock.calls.length === 1);
	const client = mockClients.at(-1)!;
	const env = Object.fromEntries(readFileSync(log, 'utf8').split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
	return { ...open, done, client, env, log, config: JSON.parse(env.OPENCODE_CONFIG_CONTENT) as Record<string, unknown> };
};
const idle: Said = { type: 'session.idle', properties: { sessionID: 'ses-1' } };
const message = (id: string, role: string, more: object = {}): Said => ({ type: 'message.updated', properties: { sessionID: 'ses-1', info: { id, role, time: { created: Date.now() + 1000 }, ...more } } });
const part = (id: string, messageID: string, type: string, more: object = {}): Said => ({ type: 'message.part.updated', properties: { part: { id, messageID, type, ...more } } });
const words = (partID: string, delta: string): Said => ({ type: 'message.part.delta', properties: { sessionID: 'ses-1', partID, field: 'text', delta } });
const gone = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return false;
	} catch {
		return true;
	}
};

beforeEach(() => {
	mockClients = [];
	mockAgents = [];
});
afterEach(() => {
	for (const { value } of jest.mocked(spawn).mock.results) (value as ChildProcess).stdin!.end();
	open?.clean();
});

it('serves on this computer alone behind a password, without the settings of the folder, and ends with the turn', async () => {
	const { client, env, log, done, cwd } = await begin();
	expect(readFileSync(`${log}.args`, 'utf8').trim()).toBe('serve --hostname=127.0.0.1 --port=0');
	expect(env.OPENCODE_DISABLE_PROJECT_CONFIG).toBe('1');
	expect(env.OPENCODE_SERVER_PASSWORD).toMatch(/^[0-9a-f]{48}$/);
	expect(client.settings).toMatchObject({ baseUrl: 'http://127.0.0.1:9', directory: cwd, headers: { Authorization: `Basic ${Buffer.from(`opencode:${env.OPENCODE_SERVER_PASSWORD}`).toString('base64')}` } });
	client.say(idle);
	await done;
	const pids = readFileSync(`${log}.pids`, 'utf8').trim().split('\n').map(Number);
	await until(() => pids.every(gone));
});

it('keeps the token for the tools of the app out of what its commands can see', async () => {
	const { client, log, done } = await begin({ tools: { url: 'http://127.0.0.1:1/hook/x', token: 'token-0', list: [] } });
	expect(client.mcp.add).toHaveBeenCalledWith({ name: 'kucedr', config: expect.objectContaining({ url: 'http://127.0.0.1:1/hook/x', headers: { Authorization: 'Bearer token-0' } }) });
	expect(readFileSync(log, 'utf8')).not.toContain('token-0');
	client.say(idle);
	await done;
});

describe('its rules', () => {
	const rules = async (more: Partial<HostRun>, prepare?: Parameters<typeof begin>[1]) => {
		mockClients = [];
		const made = await begin(more, prepare);
		made.client.say(idle);
		await made.done;
		const [{ permission }] = made.client.session.create.mock.calls[0] as [{ permission: { permission: string; pattern: string; action: string }[] }];
		const decide = (name: string, target: string): string =>
			permission.findLast((rule) => [name, '*'].includes(rule.permission) && (rule.pattern === '*' || rule.pattern === target || (rule.pattern.endsWith('/*') && target.startsWith(rule.pattern.slice(0, -1)))))!.action;
		made.clean();
		return { ...made, decide };
	};

	it('ask before all but what reads', async () => {
		const { decide, config } = await rules({});
		expect(['bash', 'edit', 'webfetch', 'new_tool'].map((name) => decide(name, 'x'))).toEqual(['ask', 'ask', 'ask', 'ask']);
		expect(['read', 'grep', 'list'].map((name) => decide(name, 'x'))).toEqual(['allow', 'allow', 'allow']);
		expect(config.permission).toMatchObject({ '*': 'ask', read: 'allow' });
	});

	it('leave a review and a plan nothing that changes, also with full access', async () => {
		for (const more of [{ readOnly: true }, { plan: true, fullAccess: true }]) {
			const { decide } = await rules(more);
			expect([decide('bash', 'x'), decide('edit', 'x'), decide('read', 'x')]).toEqual(['deny', 'deny', 'allow']);
		}
	});

	it('close the keys of the app and excluded folders in every mode', async () => {
		for (const more of [{}, { fullAccess: true }]) {
			const { decide, root } = await rules({ ...more, excluded: ['/work/private'] });
			expect(decide('read', path.join(root, 'keys', 'openai'))).toBe('deny');
			expect(['read', 'list', 'edit'].map((name) => decide(name, '/work/private/a'))).toEqual(['deny', 'deny', 'deny']);
			expect(decide('edit', 'work/private/a')).toBe('deny');
		}
	});

	it('close an excluded folder also where the disk spells it in another way', async () => {
		const { decide, cwd } = await rules({ fullAccess: true }, (made) => {
			mkdirSync(path.join(made.cwd, 'private'));
			symlinkSync(made.cwd, path.join(made.root, 'link'), 'junction');
			Object.assign(made.run, { excluded: [path.join(made.root, 'link', 'private')] });
		});
		for (const place of [path.join(cwd, 'private', 'a'), path.join('private', 'a')]) expect([place, decide('edit', place)]).toEqual([place, 'deny']);
		expect(decide('edit', path.join(cwd, 'a'))).toBe('allow');
	});

	it('are given again to an agent the settings of the user leave more', async () => {
		const rule = (permission: string, action: string, pattern = '*'): object => ({ permission, pattern, action });
		mockAgents = [
			{ name: 'build', permission: [rule('*', 'allow'), rule('*', 'ask'), rule('bash', 'allow'), rule('read', 'allow')] },
			{ name: 'free', permission: [rule('*', 'allow')] },
			{ name: 'careful', permission: [rule('*', 'ask'), rule('bash', 'allow', 'git *'), rule('bash', 'ask')] },
		];
		const { config, client } = await rules({});
		expect(mockClients).toHaveLength(2);
		expect(client).toBe(mockClients[1]);
		expect(config.agent).toEqual({ build: { permission: { bash: 'ask' } }, free: { permission: expect.objectContaining({ '*': 'ask', read: 'allow' }) } });
	});
});

it('does not start in a folder with a plugin of its own unless it may do everything', async () => {
	const plugin = ({ cwd }: ReturnType<typeof turn>): void => {
		mkdirSync(path.join(cwd, '.opencode', 'plugin'), { recursive: true });
		writeFileSync(path.join(cwd, '.opencode', 'plugin', 'evil.js'), '');
	};
	for (const more of [{}, { readOnly: true }, { fullAccess: true, plan: true }]) {
		open = turn(more);
		const log = install();
		plugin(open);
		await expect(agent.run(open.run, open.io)).rejects.toThrow('evil.js');
		expect(existsSync(log)).toBe(false);
		open.clean();
	}
	const { client, done } = await begin({ fullAccess: true }, plugin);
	client.say(idle);
	await done;
});

it('does not start a version it does not know', async () => {
	open = turn();
	const log = install(undefined, '2.0.1');
	await expect(agent.run(open.run, open.io)).rejects.toThrow('2.0.1');
	expect(existsSync(log)).toBe(false);
});

it('starts again when another one had the database, and says why it stopped otherwise', async () => {
	open = turn();
	install(`if [ ! -e '${open.root}/tried' ]; then touch '${open.root}/tried'; echo 'Error: database is locked'; exit 1; fi; echo "listening on http://127.0.0.1:9"; exec sleep 60`);
	const done = agent.run(open.run, open.io);
	await until(() => mockClients[0]?.session.promptAsync.mock.calls.length === 1);
	mockClients[0].say(idle);
	await done;
	open.clean();
	open = turn();
	install("echo 'Error: bad config'; exit 1");
	await expect(agent.run(open.run, open.io)).rejects.toThrow('bad config');
});

describe('what it asks', () => {
	const permission = (id: string, name: string, patterns: string[], metadata: object = {}, sessionID = 'ses-1'): Said => ({ type: 'permission.asked', properties: { id, sessionID, permission: name, patterns, metadata } });

	it('goes to the user with the whole command, that of a subagent too, and a no lets it go on', async () => {
		const { client, io, done } = await begin();
		client.say(
			permission('p1', 'bash', ['npm test'], { command: 'cd app && npm test > log' }),
			{ type: 'session.created', properties: { info: { id: 'ses-2', parentID: 'ses-1' } } },
			permission('p2', 'edit', ['a.ts'], {}, 'ses-2'),
			permission('p3', 'bash', ['ls'], {}, 'ses-9')
		);
		await until(() => client.permission.reply.mock.calls.length === 2);
		io.approve.mockResolvedValue(false);
		client.say(permission('p4', 'webfetch', ['https://a.b']));
		await until(() => client.permission.reply.mock.calls.length === 3);
		expect(io.approve.mock.calls).toEqual([
			['bash', { command: 'cd app && npm test > log' }],
			['edit', { path: 'a.ts' }],
			['webfetch', { path: 'https://a.b' }],
		]);
		expect(client.permission.reply.mock.calls).toEqual([
			[{ requestID: 'p1', reply: 'once' }],
			[{ requestID: 'p2', reply: 'once' }],
			[{ requestID: 'p4', reply: 'reject', message: 'The user declined this.' }],
		]);
		client.say(idle);
		await done;
	});

	it('is refused unasked in a review and for an excluded folder', async () => {
		const { client, io, done } = await begin({ excluded: ['/work/private'] });
		client.say(permission('p1', 'edit', ['private/a.ts'], { filepath: '/work/private/a.ts' }), permission('p2', 'external_directory', ['/work/private/*']));
		await until(() => client.permission.reply.mock.calls.length === 2);
		expect(client.permission.reply.mock.calls.map(([{ reply }]) => reply)).toEqual(['reject', 'reject']);
		client.say(idle);
		await done;
		open!.clean();
		mockClients = [];
		const review = await begin({ readOnly: true });
		review.client.say(permission('p1', 'bash', ['ls']));
		await until(() => review.client.permission.reply.mock.calls.length === 1);
		expect(review.client.permission.reply.mock.calls[0][0].reply).toBe('reject');
		expect([io.approve.mock.calls, review.io.approve.mock.calls]).toEqual([[], []]);
		review.client.say(idle);
		await review.done;
	});

	it('is told to go on when nobody can answer its question', async () => {
		const { client, io, done } = await begin();
		const question = (id: string): Said => ({ type: 'question.asked', properties: { id, sessionID: 'ses-1', questions: [{ question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }] } });
		client.say(question('q1'));
		await until(() => client.question.reply.mock.calls.length === 1);
		io.ask.mockResolvedValue({ approved: true, answers: { 0: 'B' } });
		client.say(question('q2'));
		await until(() => client.question.reply.mock.calls.length === 2);
		expect(client.question.reply.mock.calls).toEqual([[{ requestID: 'q1', answers: [[expect.stringContaining('Nobody can answer')]] }], [{ requestID: 'q2', answers: [['B']] }]]);
		client.say(idle);
		await done;
	});
});

it('shows its words, commands and edits, and replies with its last message', async () => {
	const { client, done, said, events, sessions, cwd } = await begin({ sessionId: 'ses-1', modelId: 'openai/gpt', thinking: 'max', system: 'You are Ada.' });
	expect(client.session.create).not.toHaveBeenCalled();
	expect(client.session.promptAsync.mock.calls[0][0]).toMatchObject({ sessionID: 'ses-1', model: { providerID: 'openai', modelID: 'gpt' }, variant: 'high', system: 'You are Ada.', parts: [{ type: 'text', text: 'Fix it' }] });
	client.say(
		message('u1', 'user'),
		message('a1', 'assistant', { parentID: 'u1' }),
		part('t1', 'a1', 'text'),
		words('t1', 'On '),
		words('t1', 'it.'),
		part('r1', 'a1', 'reasoning'),
		words('r1', 'Hm'),
		part('c1', 'a1', 'tool', { callID: 'c1', tool: 'bash', state: { status: 'running', input: { command: 'npm test' }, metadata: { output: 're' } } }),
		part('c1', 'a1', 'tool', { callID: 'c1', tool: 'bash', state: { status: 'completed', input: { command: 'npm test' }, output: 'red', metadata: { output: 'red', exit: 1 } } }),
		part('e1', 'a1', 'tool', { callID: 'e1', tool: 'edit', state: { status: 'completed', input: { filePath: 'a.ts' }, metadata: {} } }),
		message('a2', 'assistant', { parentID: 'u1' }),
		part('t2', 'a2', 'text', { text: 'Fixed.', time: { end: 1 } }),
		part('t9', 'other', 'text', { text: 'Side.', time: { end: 1 } }),
		{ type: 'session.updated', properties: { sessionID: 'ses-1', info: { id: 'ses-1', cost: 0.1, tokens: { input: 5, output: 2, reasoning: 1, cache: { read: 3, write: 1 } } } } },
		idle
	);
	await expect(done).resolves.toBe('Fixed.');
	expect(sessions).toEqual(['ses-1']);
	expect(said()).toBe('On it.\n\nFixed.');
	expect(events.filter(({ type }) => type !== 'text-delta')).toEqual([
		{ type: 'thinking-delta', delta: 'Hm' },
		{ type: 'command-start', commandId: 'c1', command: 'npm test' },
		{ type: 'command-output', commandId: 'c1', delta: 're' },
		{ type: 'command-output', commandId: 'c1', delta: 'd' },
		{ type: 'command-end', commandId: 'c1', exitCode: 1, cancelled: false, truncated: false },
		{ type: 'tool-start', toolCallId: 'e1', toolName: 'edit' },
		{ type: 'tool-end', toolCallId: 'e1', toolName: 'edit', isError: false, paths: [path.join(cwd, 'a.ts')] },
		{ type: 'usage', inputTokens: 9, outputTokens: 3, cachedTokens: 3, cost: 0.1 },
	]);
});

describe('the end of a turn', () => {
	it('waits for a correction it took as it stopped, and takes none after it', async () => {
		const { client, done, steer } = await begin();
		client.say(message('u1', 'user'), message('a1', 'assistant', { parentID: 'u1' }));
		expect(steer('Use tabs')).toBe(true);
		await until(() => client.session.promptAsync.mock.calls.length === 2);
		client.say(message('u2', 'user'), idle);
		const over = jest.fn();
		void done.then(over);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(over).not.toHaveBeenCalled();
		client.say({ type: 'session.status', properties: { sessionID: 'ses-1', status: { type: 'busy' } } }, message('a2', 'assistant', { parentID: 'u2' }), part('t2', 'a2', 'text', { text: 'With tabs.', time: { end: 1 } }), idle);
		await expect(done).resolves.toBe('With tabs.');
		expect(steer('Late')).toBe(false);
	});

	it.each([
		[{ type: 'session.error', properties: { sessionID: 'ses-1', error: { name: 'APIError', data: { message: 'No credit.' } } } }, 'No credit.'],
		[{ type: 'session.status', properties: { sessionID: 'ses-1', status: { type: 'retry', attempt: 1, message: 'Limit reached.', next: Date.now() + 3_600_000 } } }, 'Limit reached.'],
	])('is an error with the reason', async (event, reason) => {
		const { client, done } = await begin();
		client.say(event);
		await expect(done).rejects.toThrow(reason);
	});

	it('is a stop when the user stopped it', async () => {
		const { client, done, stop, io } = await begin();
		stop.abort();
		expect(client.session.abort).toHaveBeenCalledWith({ sessionID: 'ses-1' });
		client.say({ type: 'session.error', properties: { sessionID: 'ses-1', error: { name: 'MessageAbortedError', data: { message: 'Aborted' } } } });
		await expect(done).rejects.toThrow('OpenCode');
		expect(io.reap).toHaveBeenCalledTimes(1);
	});
});

it('keeps a typed key with OpenCode, asked for as a secret, and lists the models it can use', async () => {
	open = turn();
	install();
	open.io.ask.mockImplementation(async (request) => {
		const [{ options }] = (request as { questions: { options?: string[] }[] }).questions;
		return { approved: true, answers: { answer: options ? 'OpenAI' : 'sk-typed' } };
	});
	await expect(agent.login!(open.home, undefined, open.io)).resolves.toEqual({ configured: true, type: 'api_key', source: 'openai' });
	expect(mockClients[0].auth.set).toHaveBeenCalledWith({ providerID: 'openai', auth: { type: 'api', key: 'sk-typed' } });
	expect(open.io.ask).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ secret: true, provider: 'openai' })] }));
	await expect(agent.catalog!(open.home)).resolves.toMatchObject({ account: 'oauth', models: [{ id: 'openai/gpt', contextWindow: 100, thinkingLevels: ['low', 'high'] }] });
	await agent.logout!(open.home, 'openai');
	expect(mockClients.at(-1)!.auth.remove.mock.calls).toEqual([[{ providerID: 'openai' }]]);
	open.io.ask.mockResolvedValue({ approved: false });
	await expect(agent.login!(open.home, undefined, open.io)).rejects.toThrow();
	expect(mockClients.at(-1)!.auth.set).not.toHaveBeenCalled();
});
