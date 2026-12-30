import { fork, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hookUrl } from '../../../../src/shared/hook';
import type { FromChild } from '../../../../src/main/coding/host/protocol';
import { AgentsDaemon, type HeldPty } from '../../../../src/main/daemon/client';

jest.mock('node:child_process', () => {
	const actual = jest.requireActual('node:child_process');
	return { ...actual, fork: jest.fn(actual.fork), spawn: jest.fn(actual.spawn) };
});
const startPty = jest.fn();
jest.mock('../../../../src/main/daemon/pty', () => ({ startPty: (...args: unknown[]) => startPty(...args) }));

const LATE = 3000;
const HOOK = { id: 'terminal-1', token: 'launch-token' };
const options = { cols: 80, rows: 24, cwd: '/tmp', env: {} };
const realTimeout = global.setTimeout;
const before = { argv: process.argv, title: process.title, platform: Object.getOwnPropertyDescriptor(process, 'platform')! };

let folder: string;
let server: net.Server;
let closeHooks: () => void;
let beat: () => void;
let late: { ms: number; run: () => void }[];
let exit: jest.SpyInstance;
let apps: AgentsDaemon[];
let hangup: NodeJS.SignalsListener[];

const pause = (ms: number): Promise<void> => new Promise((resolve) => realTimeout(resolve, ms));
const until = async (done: () => boolean): Promise<void> => {
	for (let tries = 0; !done() && tries < 400; tries += 1) await pause(5);
	expect(done()).toBe(true);
};
const elapse = (ms: number): void => late.filter((timer) => timer.ms === ms).forEach((timer) => timer.run());
const app = (): AgentsDaemon => {
	const made = new AgentsDaemon(folder, 'agents');
	apps.push(made);
	return made;
};
const quit = async (agents: AgentsDaemon): Promise<void> => {
	const count = (): Promise<number> => new Promise((resolve) => server.getConnections((_error, open) => resolve(open)));
	const open = await count();
	agents.disconnect();
	for (let tries = 0; (await count()) >= open && tries < 200; tries += 1) await pause(5);
};

interface Program {
	readonly process: object;
	readonly write: jest.Mock;
	readonly resize: jest.Mock;
	readonly kill: jest.Mock;
	say: (data: string) => void;
	end: (exitCode: number, signal?: number) => void;
}
const program = (): Program => {
	const made: Program = { write: jest.fn(), resize: jest.fn(), kill: jest.fn(), say: () => undefined, end: () => undefined, process: {} };
	Object.assign(made.process, {
		pid: 77,
		write: made.write,
		resize: made.resize,
		kill: made.kill,
		onData: (listener: (data: string) => void) => (made.say = listener),
		onExit: (listener: (event: object) => void) => (made.end = (exitCode, signal) => listener({ exitCode, signal })),
	});
	startPty.mockReturnValueOnce(made.process);
	return made;
};
const post = (port: number, event: object, token = HOOK.token): Promise<Response> =>
	fetch(hookUrl(port, HOOK.id), {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(event),
	});
const event = (name: string, more: object = {}): object => ({ hook_event_name: name, ...more });
const listen = async (agents: AgentsDaemon, answer: (name: string) => 202 | { status: number; json: unknown } = () => 202): Promise<string[]> => {
	const heard: string[] = [];
	await agents.ready((_id, body) => {
		const { hook_event_name: name, prompt } = JSON.parse(body);
		heard.push(prompt ? `${name} ${prompt}` : name);
		return answer(name);
	});
	return heard;
};

beforeEach(async () => {
	folder = mkdtempSync(path.join(tmpdir(), 'daemon-'));
	writeFileSync(path.join(folder, 'agents.token'), 'daemon-token\n');
	late = [];
	apps = [];
	startPty.mockReset();
	exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
	jest.spyOn(global, 'setTimeout').mockImplementation(((run: (...args: unknown[]) => void, ms = 0, ...args: unknown[]) => {
		if (ms < LATE) return realTimeout(run, ms, ...args);
		late.push({ ms, run: () => run(...args) });
		return undefined;
	}) as never);
	jest.spyOn(global, 'setInterval').mockImplementation(((run: () => void) => void (beat = run)) as never);
	const create = jest.spyOn(net, 'createServer');
	hangup = process.listeners('SIGHUP');
	process.argv = [process.execPath, 'agents.js', path.join(folder, 'agents.sock'), path.join(folder, 'agents.token')];
	await jest.isolateModulesAsync(async () => {
		await import('../../../../src/main/daemon/agents');
		({ closeHooks } = await import('../../../../src/main/tasks/tasks_hook_close'));
	});
	process.argv = before.argv;
	server = create.mock.results[0].value;
	create.mockRestore();
	await until(() => server.listening);
});

afterEach(async () => {
	for (const { value } of jest.mocked(fork).mock.results) value.kill('SIGKILL');
	for (const made of apps) made.disconnect();
	await new Promise((resolve) => server.close(resolve));
	await pause(1);
	closeHooks();
	for (const listener of process.listeners('SIGHUP')) if (!hangup.includes(listener)) process.off('SIGHUP', listener);
	process.title = before.title;
	Object.defineProperty(process, 'platform', before.platform);
	jest.restoreAllMocks();
	rmSync(folder, { recursive: true, force: true });
});

describe('who may talk to it', () => {
	const closed = (...lines: string[]): Promise<string> =>
		new Promise((resolve) => {
			let said = '';
			const socket = net.connect(path.join(folder, 'agents.sock'), () => socket.write(lines.map((line) => `${line}\n`).join('')));
			socket.on('data', (chunk) => (said += chunk));
			socket.on('close', () => resolve(said));
		});

	it('is only one that knows its token', async () => {
		expect(statSync(path.join(folder, 'agents.sock')).mode & 0o077).toBe(0);
		const spawn = JSON.stringify({ t: 'spawn', id: 'p1', file: '/bin/sh', args: [], options });
		await expect(closed(JSON.stringify({ t: 'hello', token: 'daemon-tokex' }), spawn)).resolves.toBe('');
		await expect(closed(JSON.stringify({ t: 'hello' }), spawn)).resolves.toBe('');
		await expect(closed(JSON.stringify({ t: 'ready', token: 'daemon-token' }), spawn)).resolves.toBe('');
		await expect(closed('not json', spawn)).resolves.toBe('');
		expect(startPty).not.toHaveBeenCalled();
	});

	it('is one app at a time, the latest', async () => {
		const first = app();
		await first.connect();
		const bot = program();
		const pty = await first.spawn('p1', '/bin/claude', [], options, { session: 'chat-1' });
		const gone = jest.fn();
		pty.onExit(gone);
		const second = app();
		await expect(second.connect()).resolves.toMatchObject([{ id: 'p1', pid: 77, meta: { session: 'chat-1' } }]);
		await until(() => gone.mock.calls.length === 1);
		expect(bot.kill).not.toHaveBeenCalled();
	});
});

describe('a program', () => {
	it('is started, typed into, resized and ended for the app', async () => {
		const agents = app();
		const bot = program();
		const pty = await agents.spawn('p1', '/bin/claude', ['--bot'], options, {});
		expect(startPty).toHaveBeenCalledWith('/bin/claude', ['--bot'], options);
		const data = jest.fn();
		const gone = jest.fn();
		pty.onData(data);
		pty.onExit(gone);
		bot.say('hi');
		pty.write('ls\r');
		pty.resize(100, 30);
		pty.kill();
		await until(() => bot.kill.mock.calls.length === 1);
		expect(bot.write).toHaveBeenCalledWith('ls\r');
		expect(bot.resize).toHaveBeenCalledWith(100, 30);
		elapse(LATE);
		expect(bot.kill.mock.calls).toEqual([[undefined], ['SIGKILL']]);
		bot.end(0, 15);
		await until(() => gone.mock.calls.length === 1);
		expect(data.mock.calls).toEqual([['hi']]);
		expect(gone).toHaveBeenCalledWith({ exitCode: 0, signal: 15 });
		await quit(agents);
		await expect(app().connect()).resolves.toEqual([]);
	});

	it('that cannot start says why and leaves the others alone', async () => {
		const agents = app();
		const bot = program();
		const pty = await agents.spawn('p1', '/bin/claude', [], options, {});
		startPty.mockImplementationOnce(() => {
			throw new Error('posix_spawnp failed.');
		});
		await expect(agents.spawn('p2', '/bin/none', [], options, {})).rejects.toThrow('posix_spawnp failed.');
		bot.resize.mockImplementationOnce(() => {
			throw new Error('ioctl(2) failed, EBADF');
		});
		pty.resize(1, 1);
		pty.write('x');
		await until(() => bot.write.mock.calls.length === 1);
	});

	it('runs on when the app quits, with its latest output for the next one', async () => {
		const first = app();
		const bot = program();
		const pty = await first.spawn('p1', '/bin/claude', [], options, { session: 'chat-1' });
		bot.say('wide');
		pty.resize(40, 10);
		await until(() => bot.resize.mock.calls.length === 1);
		await quit(first);
		expect(bot.kill).not.toHaveBeenCalled();
		bot.say('narrow');
		elapse(4000);
		expect(exit).not.toHaveBeenCalled();
		const held = await app().connect();
		expect(held).toEqual([{ id: 'p1', pid: 77, cols: 40, rows: 10, buffer: 'wide\x1b[8;24;80tnarrow', meta: { session: 'chat-1' } }]);
	});

	it('leaves no more than a megabyte of output, cut at a line', async () => {
		const first = app();
		const bot = program();
		await first.spawn('p1', '/bin/claude', [], options, {});
		await quit(first);
		for (let line = 0; line < 1100; line += 1) bot.say(`${line} ${'x'.repeat(1019)}\n`);
		const [{ buffer }] = (await app().connect()) as HeldPty[];
		expect(buffer.length).toBeLessThanOrEqual(1024 * 1024);
		expect(buffer).toMatch(/^\d+ x+\n/);
		expect(buffer.endsWith(`1099 ${'x'.repeat(1019)}\n`)).toBe(true);
	});

	it('that ended while the app was closed is told to the next one until it took it', async () => {
		const first = app();
		const bot = program();
		await first.spawn('p1', '/bin/claude', [], options, {});
		await quit(first);
		bot.end(3);
		for (let tries = 0; tries < 2; tries += 1) {
			const agents = app();
			const [held] = await agents.connect();
			expect(held.id).toBe('p1');
			if (tries) {
				const gone = jest.fn();
				agents.pty('p1', 77).onExit(gone);
				await agents.ready(() => 202);
				await until(() => gone.mock.calls.length === 1);
				expect(gone).toHaveBeenCalledWith({ exitCode: 3 });
			}
			await quit(agents);
		}
		await expect(app().connect()).resolves.toEqual([]);
	});
});

describe('what the hooks of a program tell', () => {
	const started = async (): Promise<{ agents: AgentsDaemon; bot: Program; port: number }> => {
		const agents = app();
		const bot = program();
		await agents.spawn('p1', '/bin/claude', [], options, {}, HOOK);
		return { agents, bot, port: agents.port! };
	};

	it('comes only under the token of its launch and while it runs', async () => {
		const { agents, bot, port } = await started();
		const heard = await listen(agents);
		expect((await post(port, event('Stop'), 'another')).status).toBe(401);
		expect((await post(port, event('Stop'))).status).toBe(202);
		await until(() => heard.length === 1);
		bot.end(0);
		expect((await post(port, event('Stop'))).status).toBe(404);
		expect(heard).toEqual(['Stop']);
	});

	it('gets the answer of the app to a prompt and no wait for anything else', async () => {
		const { agents, port } = await started();
		await listen(agents, (name) => ({ status: 200, json: { told: name } }));
		const prompt = await post(port, event('UserPromptSubmit', { prompt: 'Fix it' }));
		await expect(prompt.json()).resolves.toEqual({ told: 'UserPromptSubmit' });
		expect((await post(port, event('Stop'))).status).toBe(202);
	});

	it('goes on without an answer after four seconds', async () => {
		const { agents, port } = await started();
		const asked = jest.fn();
		await agents.ready(() => {
			asked();
			return new Promise(() => undefined);
		});
		const answered = post(port, event('UserPromptSubmit', { prompt: 'Fix it' }));
		await until(() => asked.mock.calls.length === 1);
		elapse(4000);
		expect((await answered).status).toBe(202);
	});

	it('waits in order for the next app, but for commands', async () => {
		const { agents, bot, port } = await started();
		await listen(agents);
		await quit(agents);
		await post(port, event('UserPromptSubmit', { prompt: 'One' }));
		await post(port, event('Command', { command: 'npm test' }));
		await post(port, event('PostToolUse'));
		await post(port, event('Stop'));
		await post(port, event('UserPromptSubmit', { prompt: 'Two' }));
		bot.end(1);
		const next = app();
		await next.connect();
		const gone = jest.fn();
		const heard: string[] = [];
		next.pty('p1', 77).onExit(() => gone([...heard]));
		await next.ready((_id, body) => {
			const { hook_event_name: name, prompt } = JSON.parse(body);
			heard.push(prompt ?? name);
			return 202;
		});
		await until(() => gone.mock.calls.length === 1);
		expect(gone).toHaveBeenCalledWith(['One', 'Stop', 'Two']);
	});

	it('tells an app that starts in the middle of a turn its prompt again, until the turn ended', async () => {
		const { agents, port } = await started();
		await listen(agents);
		await post(port, event('UserPromptSubmit', { prompt: 'One' }));
		await quit(agents);
		const second = app();
		await second.connect();
		await expect(listen(second)).resolves.toEqual(['UserPromptSubmit One']);
		await post(port, event('Stop'));
		await pause(30);
		await quit(second);
		const third = app();
		await third.connect();
		await expect(listen(third)).resolves.toEqual([]);
	});

	it('tells it again that the program waits for the user, until they typed or it went on', async () => {
		const { agents, port } = await started();
		await listen(agents);
		await post(port, event('Notification'));
		await pause(30);
		await quit(agents);
		const second = app();
		await second.connect();
		await expect(listen(second)).resolves.toEqual(['Notification']);
		second.pty('p1', 77).write('\x1b[I');
		await pause(30);
		await quit(second);
		const third = app();
		await third.connect();
		await expect(listen(third)).resolves.toEqual(['Notification']);
		third.pty('p1', 77).write('y');
		await pause(30);
		await quit(third);
		const fourth = app();
		await fourth.connect();
		await expect(listen(fourth)).resolves.toEqual([]);
	});

	it('tells it again that the user stopped the turn, until the next one', async () => {
		const { agents, port } = await started();
		await listen(agents);
		await post(port, event('Interrupt'));
		await pause(30);
		await quit(agents);
		const second = app();
		await second.connect();
		await expect(listen(second)).resolves.toEqual(['Interrupt']);
		await post(port, event('UserPromptSubmit', { prompt: 'Two' }));
		await quit(second);
		const third = app();
		await third.connect();
		await expect(listen(third)).resolves.toEqual(['UserPromptSubmit Two']);
	});

	it('is forgotten with a program the app ends', async () => {
		const { agents, bot, port } = await started();
		await post(port, event('UserPromptSubmit', { prompt: 'One' }));
		agents.pty('p1', 77).kill();
		await until(() => bot.kill.mock.calls.length === 1);
		bot.end(0);
		await quit(agents);
		const next = app();
		await expect(next.connect()).resolves.toEqual([]);
		await expect(listen(next)).resolves.toEqual([]);
	});
});

describe('a turn of a coding agent', () => {
	const WORKER = `
		process.on('message', (message) => {
			if (message.type === 'run') for (const said of JSON.parse(message.input)) process.send(said);
			if (message.type === 'approval') process.send({ type: 'done', output: message.response });
			if (message.type === 'steer') process.send({ type: 'done', output: { cwd: process.cwd(), node: process.env.ELECTRON_RUN_AS_NODE, own: process.env.OWN, foreign: process.env.HOME ?? null, pid: process.pid } });
			if (message.type === 'abort') process.exit(3);
		});`;
	const approve = (kind: string): object => ({ type: 'approve', requestId: 'q1', request: { kind, toolName: 'bash', input: {} } });
	const word = (delta: string): object => ({ type: 'event', event: { type: 'text-delta', delta } });
	let start: { script: string; cwd: string; env: Record<string, string> };
	const run = (says: object[], fullAccess = false): never => ({ type: 'run', input: JSON.stringify(says), fullAccess }) as never;
	const follow = (agents: AgentsDaemon, id = 'r1'): FromChild[] => {
		const heard: FromChild[] = [];
		agents.turn(id).listen((message) => heard.push(message));
		return heard;
	};
	const gone = (pid: number): boolean => {
		try {
			process.kill(pid, 0);
			return false;
		} catch {
			return true;
		}
	};

	beforeEach(() => {
		start = { script: path.join(folder, 'worker.cjs'), cwd: folder, env: { OWN: '1' } };
		writeFileSync(start.script, WORKER);
	});

	it('runs in a process of its own with only the environment it is given, and is over with its reply', async () => {
		const agents = app();
		await agents.connect();
		await agents.ready(() => 202);
		const heard: FromChild[] = [];
		const turn = agents.turn('r1', start);
		turn.listen((message) => heard.push(message));
		turn.post({ type: 'steer', id: 's1', text: '' });
		await until(() => heard.length === 1);
		const { output } = heard[0] as { output: { cwd: string; pid: number } };
		expect(output).toMatchObject({ node: '1', own: '1', foreign: null });
		expect(output.cwd.endsWith(path.basename(folder))).toBe(true);
		await until(() => gone(output.pid));
		await pause(50);
		expect(heard).toHaveLength(1);
	});

	it('that goes without a word is told as such', async () => {
		const agents = app();
		await agents.connect();
		await agents.ready(() => 202);
		const turn = agents.turn('r1', start);
		const heard: FromChild[] = [];
		turn.listen((message) => heard.push(message));
		turn.post({ type: 'abort' });
		await until(() => heard.length === 1);
		expect(heard).toEqual([{ type: 'exit', code: 3 }]);
	});

	it('goes on while the app is closed and tells the next one all it said', async () => {
		const first = app();
		await first.connect();
		first.turn('r1', start).post(run([word('Hel'), word('lo'), { type: 'done', output: 'Hello' }]));
		await pause(300);
		await quit(first);
		const next = app();
		await next.connect();
		expect(next.left).toEqual(['r1']);
		const heard = follow(next);
		await next.ready(() => 202);
		await until(() => heard.length === 3);
		expect(heard).toEqual([word('Hel'), word('lo'), { type: 'done', output: 'Hello' }]);
		await pause(30);
		await quit(next);
		const last = app();
		await last.connect();
		expect(last.left).toEqual([]);
	});

	it('that may do everything gets its yes with no app to ask, and one that may not waits for it', async () => {
		const first = app();
		await first.connect();
		first.turn('free', start).post(run([approve('permission')], true));
		first.turn('asks', start).post(run([approve('permission')]));
		first.turn('input', start).post(run([approve('input')], true));
		await pause(300);
		await quit(first);
		await pause(100);
		const next = app();
		await next.connect();
		const [free, asks, input] = [follow(next, 'free'), follow(next, 'asks'), follow(next, 'input')];
		await next.ready(() => 202);
		await until(() => free.length === 2 && asks.length === 1 && input.length === 1);
		expect(free[1]).toEqual({ type: 'done', output: { approved: true } });
		await pause(50);
		expect([asks, input]).toEqual([[approve('permission')], [approve('input')]]);
		next.turn('asks', undefined).post({ type: 'approval', requestId: 'q1', response: { approved: false } });
		await until(() => asks.length === 2);
		expect(asks[1]).toEqual({ type: 'done', output: { approved: false } });
	});

	it('that the app ends stops its process and leaves nothing to tell', async () => {
		const agents = app();
		await agents.connect();
		await agents.ready(() => 202);
		const turn = agents.turn('r1', start);
		const heard = jest.fn();
		turn.listen(heard);
		turn.post(run([word('Hi'), approve('permission')]));
		await until(() => heard.mock.calls.length === 2);
		void turn.end();
		await quit(agents);
		const next = app();
		await next.connect();
		expect(next.left).toEqual([]);
		await quit(next);
		elapse(4000);
		expect(exit).toHaveBeenCalledWith(0);
	});
});

it('ends only with no app, no work and nothing left to tell', async () => {
	const agents = app();
	await agents.connect();
	elapse(30_000);
	elapse(4000);
	expect(exit).not.toHaveBeenCalled();
	await quit(agents);
	elapse(4000);
	expect(exit).toHaveBeenCalledWith(0);
});

it('keeps a Mac awake only while a program works', async () => {
	const awake = jest.mocked(spawn).mockImplementation((() => ({ on: jest.fn() })) as never);
	const agents = app();
	program();
	await agents.spawn('p1', '/bin/claude', [], options, {}, HOOK);
	const nights = (platform: string): number => {
		Object.defineProperty(process, 'platform', { value: platform });
		awake.mockClear();
		beat();
		Object.defineProperty(process, 'platform', before.platform);
		return awake.mock.calls.filter(([file]) => file === '/usr/bin/caffeinate').length;
	};
	expect(nights('darwin')).toBe(1);
	expect(nights('linux')).toBe(0);
	await post(agents.port!, event('Stop', { background_tasks: [{ type: 'subagent' }] }));
	expect(nights('darwin')).toBe(1);
	await post(agents.port!, event('Notification'));
	expect(nights('darwin')).toBe(0);
	await post(agents.port!, event('UserPromptSubmit', { prompt: 'Go' }));
	expect(nights('darwin')).toBe(1);
	await post(agents.port!, event('Stop'));
	expect(nights('darwin')).toBe(0);
});
