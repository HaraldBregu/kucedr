import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentsDaemon } from '../../../../src/main/daemon/client';

type Said = Record<string, unknown>;

let folder: string;
let server: net.Server | undefined;
let socket: net.Socket | undefined;
let received: Said[];
const clients: AgentsDaemon[] = [];

const at = (name: string): string => path.join(folder, name);
const until = async (done: () => boolean): Promise<void> => {
	for (let tries = 0; !done() && tries < 200; tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));
	expect(done()).toBe(true);
};
const say = (...messages: Said[]): void => void socket!.write(messages.map((message) => `${JSON.stringify(message)}\n`).join(''));
const asked = (t: string): Said[] => received.filter((message) => message.t === t);

const daemon = async (held: Said = {}, answers = true): Promise<void> => {
	writeFileSync(at('agents.token'), 'daemon-token\n');
	server = net.createServer((client) => {
		socket = client;
		let rest = '';
		client.on('error', () => undefined);
		client.on('data', (chunk) => {
			rest += chunk.toString();
			const lines = rest.split('\n');
			rest = lines.pop()!;
			for (const line of lines) {
				const message = JSON.parse(line) as Said;
				received.push(message);
				if (message.t === 'hello' && answers) say({ t: 'held', port: 4321, ptys: [], turns: [], ...held });
			}
		});
	});
	await new Promise<void>((resolve) => server!.listen(at('agents.sock'), resolve));
};
const stop = async (): Promise<void> => {
	const closed = new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
	socket?.destroy();
	await closed;
	server = undefined;
};
const client = (script?: string): AgentsDaemon => {
	const made = new AgentsDaemon(folder, 'agents', script);
	clients.push(made);
	return made;
};
const options = { cols: 80, rows: 24, cwd: '/tmp', env: { A: '1' } };
const spawned = async (agents: AgentsDaemon, id = 'p1'): Promise<Awaited<ReturnType<AgentsDaemon['spawn']>>> => {
	const pty = agents.spawn(id, '/bin/claude', ['--bot'], options, { session: 'chat-1' }, { id: 'terminal-1', token: 't', more: 'no' } as never);
	await until(() => asked('spawn').some((message) => message.id === id));
	say({ t: 'spawned', id, pid: 77 });
	return pty;
};

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'agents-'));
	received = [];
	socket = undefined;
});
afterEach(async () => {
	for (const made of clients.splice(0)) made.disconnect();
	await stop();
	rmSync(folder, { recursive: true, force: true });
});

it('says the token of the daemon first and takes over what it runs', async () => {
	const item = { id: 'p1', pid: 9, cols: 80, rows: 24, buffer: 'hi', meta: { session: 'chat-1' } };
	await daemon({ ptys: [item], turns: ['r1'] });
	const agents = client();
	await expect(agents.runs()).resolves.toBe(true);
	await expect(Promise.all([agents.connect(), agents.connect()])).resolves.toEqual([[item], [item]]);
	expect(received).toEqual([{ t: 'hello', token: 'daemon-token' }]);
	expect([agents.port, agents.left, agents.held]).toEqual([4321, ['r1'], ['r1']]);
	expect(agents.holds('r1')).toBe(true);
});

it('starts none when it only looks for one that runs', async () => {
	const agents = client();
	await expect(agents.runs()).resolves.toBe(false);
	await expect(agents.connect()).resolves.toEqual([]);
});

it('starts a daemon with a new token only the user can read', async () => {
	folder = path.join(folder, 'new');
	const script = path.join(folder, '..', 'daemon.cjs');
	writeFileSync(
		script,
		`const net = require('node:net');
		const [socket, token] = process.argv.slice(2);
		net.createServer((client) => {
			client.on('data', (chunk) => {
				const hello = JSON.parse(String(chunk));
				const known = hello.token === require('node:fs').readFileSync(token, 'utf8');
				client.write(JSON.stringify({ t: 'held', port: process.env.ELECTRON_RUN_AS_NODE === '1' && known ? 1 : 0, ptys: [] }) + '\\n');
			});
			client.on('close', () => process.exit(0));
		}).listen(socket);`
	);
	try {
		const agents = client(script);
		await agents.connect();
		expect(agents.port).toBe(1);
		expect(statSync(folder).mode & 0o777).toBe(0o700);
		expect(statSync(at('agents.token')).mode & 0o777).toBe(0o600);
		expect(readFileSync(at('agents.token'), 'utf8')).toMatch(/^[0-9a-f]{64}$/);
	} finally {
		folder = path.join(folder, '..');
	}
});

it('gives up on a daemon that does not come up, and tries again the next time', async () => {
	const script = at('daemon.cjs');
	writeFileSync(script, 'process.exit(1)');
	const agents = client(script);
	await expect(agents.connect()).rejects.toThrow('The agents daemon did not start.');
	await daemon();
	await expect(agents.connect()).resolves.toEqual([]);
}, 15_000);

it('gives up on a daemon that takes the call and never answers', async () => {
	await daemon({}, false);
	const agents = client();
	jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
	try {
		const failed = expect(agents.connect()).rejects.toThrow('The agents daemon did not answer.');
		for (let tries = 0; !received.length && tries < 1000; tries += 1) await new Promise((resolve) => setImmediate(resolve));
		jest.advanceTimersByTime(10_000);
		await failed;
	} finally {
		jest.useRealTimers();
	}
});

describe('a program of the daemon', () => {
	it('is started with the id and token its hooks have and nothing more of its launch', async () => {
		await daemon();
		const pty = await spawned(client());
		expect(pty.pid).toBe(77);
		expect(asked('spawn')).toEqual([{ t: 'spawn', id: 'p1', file: '/bin/claude', args: ['--bot'], options, meta: { session: 'chat-1' }, hook: { id: 'terminal-1', token: 't' } }]);
		pty.write('ls\r');
		pty.resize(100, 30);
		pty.kill();
		pty.kill('SIGKILL');
		await until(() => asked('kill').length === 2);
		expect(received.slice(2)).toEqual([
			{ t: 'write', id: 'p1', data: 'ls\r' },
			{ t: 'resize', id: 'p1', cols: 100, rows: 30 },
			{ t: 'kill', id: 'p1' },
			{ t: 'kill', id: 'p1', signal: 'SIGKILL' },
		]);
	});

	it('says why it did not start', async () => {
		await daemon();
		const failed = client().spawn('p1', '/bin/none', [], options, {});
		const checked = expect(failed).rejects.toThrow('posix_spawnp failed.');
		await until(() => asked('spawn').length === 1);
		expect(asked('spawn')[0]).not.toHaveProperty('hook');
		say({ t: 'failed', id: 'p1', error: 'posix_spawnp failed.' });
		await checked;
	});

	it('loses nothing of what it says however it is cut on the way', async () => {
		await daemon();
		const pty = await spawned(client());
		const heard: string[] = [];
		pty.onData((data) => heard.push(data));
		const bytes = Buffer.from(['Grüße', 'a\nb', '\x1b[31m'].map((data) => `${JSON.stringify({ t: 'data', id: 'p1', data })}\n`).join(''));
		for (const byte of bytes) {
			socket!.write(Buffer.from([byte]));
			if (byte > 127) await new Promise((resolve) => setTimeout(resolve, 2));
		}
		await until(() => heard.length === 3);
		expect(heard).toEqual(['Grüße', 'a\nb', '\x1b[31m']);
	});


	it('tells its output and its end to a listener that comes late, and then lets the daemon forget it', async () => {
		await daemon({ ptys: [{ id: 'p1', pid: 9, cols: 80, rows: 24, buffer: '', meta: {} }] });
		const agents = client();
		await agents.connect();
		const pty = agents.pty('p1', 9);
		say({ t: 'data', id: 'p1', data: 'one' }, { t: 'data', id: 'p1', data: 'two' }, { t: 'exit', id: 'p1', exitCode: 3, signal: 0, n: 8 });
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(asked('took')).toEqual([]);
		const data = jest.fn();
		const exit = jest.fn();
		pty.onData(data);
		pty.onExit(exit);
		await until(() => asked('took').length === 1);
		expect(data.mock.calls).toEqual([['one'], ['two']]);
		expect(exit.mock.calls).toEqual([[{ exitCode: 3 }]]);
		expect(asked('took')).toEqual([{ t: 'took', n: 8 }]);
	});

	it('has gone with a daemon that dies, and the next one is reached again', async () => {
		await daemon();
		const agents = client();
		const pty = await spawned(agents);
		const exit = jest.fn();
		pty.onExit(exit);
		const waits = agents.spawn('p2', '/bin/claude', [], options, {});
		const failed = expect(waits).rejects.toThrow('The agents daemon closed.');
		const heard = jest.fn();
		agents.turn('r1', { script: '/x.js', cwd: '/tmp', env: {} }).listen(heard);
		await until(() => asked('run').length === 1 && asked('spawn').length === 2);
		await stop();
		await failed;
		expect(exit.mock.calls).toEqual([[{ exitCode: 1, signal: 9 }]]);
		expect(heard.mock.calls).toEqual([[{ type: 'exit', code: null }]]);
		expect([agents.port, agents.held]).toEqual([undefined, []]);

		rmSync(at('agents.sock'), { force: true });
		received = [];
		await daemon();
		await expect(spawned(agents, 'p3')).resolves.toMatchObject({ pid: 77 });
		expect(received[0]).toEqual({ t: 'hello', token: 'daemon-token' });
	});

	it('is left alone, and nobody is told of an end, when the app closes', async () => {
		await daemon();
		const agents = client();
		const pty = await spawned(agents);
		const exit = jest.fn();
		pty.onExit(exit);
		agents.disconnect();
		pty.kill();
		await stop();
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(exit).not.toHaveBeenCalled();
		expect(asked('kill')).toEqual([]);
		await expect(agents.connect()).rejects.toThrow();
	});
});

describe('the hooks of its programs', () => {
	it('come once the app is ready, and each is answered with what the app says', async () => {
		await daemon();
		const agents = client();
		await agents.connect();
		const hook = jest.fn((id: string) => {
			if (id === 'broken') throw new Error('no');
			return id === 'terminal-1' ? { status: 200, json: { a: 1 } } : 202;
		});
		const done = jest.fn();
		void agents.ready(hook).then(done);
		await until(() => asked('ready').length === 1);
		say({ t: 'hook', id: 'terminal-1', body: '{}', at: 5, n: 1 }, { t: 'hook', id: 'terminal-2', body: '[]', at: 6, n: 2 }, { t: 'hook', id: 'broken', body: '', at: 7, n: 3 });
		await until(() => asked('took').length === 3);
		expect(done).not.toHaveBeenCalled();
		say({ t: 'live' });
		await until(() => done.mock.calls.length === 1);
		expect(hook.mock.calls).toEqual([['terminal-1', '{}', 5], ['terminal-2', '[]', 6], ['broken', '', 7]]);
		expect(asked('took')).toEqual(expect.arrayContaining([{ t: 'took', n: 1, answer: { status: 200, json: { a: 1 } } }, { t: 'took', n: 2, answer: 202 }, { t: 'took', n: 3, answer: 500 }]));
	});

	it('are asked for again from a daemon started anew, and not from one that takes none', async () => {
		await daemon();
		const agents = client();
		await agents.connect();
		void agents.ready(() => 202);
		await until(() => asked('ready').length === 1);
		await stop();
		rmSync(at('agents.sock'), { force: true });
		await new Promise((resolve) => setTimeout(resolve, 20));
		await daemon();
		await agents.connect();
		await until(() => asked('ready').length === 2);

		await stop();
		rmSync(at('agents.sock'), { force: true });
		await new Promise((resolve) => setTimeout(resolve, 20));
		received = [];
		await daemon({ port: undefined });
		const old = client();
		await old.connect();
		await expect(old.ready(() => 202)).resolves.toBeUndefined();
		expect(asked('ready')).toEqual([]);
	});
});

describe('a turn of the daemon', () => {
	const start = { script: '/x.js', cwd: '/tmp', env: { A: '1' } };

	it('keeps what it says for the one who follows it, and a request until it is answered', async () => {
		await daemon();
		const agents = client();
		await agents.connect();
		const turn = agents.turn('r1', start);
		const approve = { type: 'approve', requestId: 'q1', request: { toolName: 'bash', input: {} } };
		say({ t: 'turn', id: 'r1', n: 1, message: { type: 'event', event: { type: 'text-delta', delta: 'Hi' } } }, { t: 'turn', id: 'r1', n: 2, message: approve });
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(asked('run')).toEqual([{ t: 'run', id: 'r1', ...start, execPath: process.execPath }]);
		expect(asked('took')).toEqual([]);
		const heard = jest.fn();
		turn.listen(heard);
		await until(() => asked('took').length === 1);
		expect(heard.mock.calls.map(([message]) => message.type)).toEqual(['event', 'approve']);
		expect(asked('took')).toEqual([{ t: 'took', n: 1 }]);
		turn.post({ type: 'approval', requestId: 'q1', response: { approved: false } });
		await until(() => asked('post').length === 1);
		expect(asked('took')).toEqual([{ t: 'took', n: 1 }, { t: 'took', n: 2 }]);
	});

	it('is followed again after a restart of the app, or known to be over', async () => {
		await daemon({ turns: ['r1'] });
		const agents = client();
		await agents.connect();
		const heard = jest.fn();
		agents.turn('r1').listen(heard);
		say({ t: 'turn', id: 'r1', n: 4, message: { type: 'done', output: 'Fixed.' } });
		await until(() => heard.mock.calls.length === 1);
		expect(asked('run')).toEqual([]);
		const gone = jest.fn();
		agents.turn('r9').listen(gone);
		expect(gone.mock.calls).toEqual([[{ type: 'exit', code: null }]]);
	});

	it('that was ended is ended once and what it still says is dropped', async () => {
		await daemon();
		const agents = client();
		await agents.connect();
		const turn = agents.turn('r1', start);
		const heard = jest.fn();
		turn.listen(heard);
		await turn.end();
		await turn.end();
		expect(agents.holds('r1')).toBe(false);
		await until(() => asked('end').length === 1);
		say({ t: 'turn', id: 'r1', n: 5, message: { type: 'done', output: '' } });
		await until(() => asked('took').length === 1);
		expect(asked('end')).toEqual([{ t: 'end', id: 'r1' }]);
		expect(heard).not.toHaveBeenCalled();
	});
});
