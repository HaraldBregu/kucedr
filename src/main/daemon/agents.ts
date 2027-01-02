import { fork, spawn, type ChildProcess } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import type { IPty, IPtyForkOptions } from 'node-pty';
import { killTree } from '../coding/harness/tree';
import type { FromChild, FromHost, ToHost } from '../coding/host/protocol';
import { printedAt } from '../../shared/terminal';
import { hookDigest } from '../tasks/tasks_hook_digest';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { hooks, listener, type HookAnswer } from '../tasks/tasks_hook_state';
import { typed } from '../terminal/typed';
import { startPty } from './pty';

// The agents daemon: the bots' work runs here, apart from the app, so it goes on when the app quits, crashes or updates: the
// programs of their terminal chats, whose hooks post to it, and the turns of bots on a coding agent, each in a process of its
// own (see coding/host/worker.ts). The app talks to it over a socket, one line of JSON a message, after the token from a file
// only the user can read; one app at a time, a new one takes over. What the app must not miss, a turn's words and requests, a
// program's hook posts and its exit, is numbered and kept until the app says it took it, so what happens while the app is
// closed reaches it at its next start, in order. Of a program's output it keeps the latest, for the app to show again. It ends
// once nothing runs, nothing is kept and no app is connected.
// ponytail: a program's output is kept from a line start, without the terminal modes set before it; the app's own buffer keeps them.
// ponytail: what is kept lives in memory, so a restart of the computer loses it; the app then goes on with the work itself.
const [socketPath, tokenPath] = process.argv.slice(2);
const token = Buffer.from(readFileSync(tokenPath, 'utf8').trim());
const MAXIMUM_BUFFER = 1024 * 1024;
const MAXIMUM_KEPT = 32 * 1024 * 1024;
const ANSWER_MS = 4_000;
const FORCE_KILL_MS = 3_000;
const AWAKE_SECONDS = 60;

interface Program {
	readonly pty: IPty;
	buffer: string;
	cols: number;
	rows: number;
	readonly meta: unknown;
	// The id its hooks post under.
	readonly hook?: string;
	ended?: boolean;
	// The app ended it, and wants nothing more of it.
	closing?: boolean;
	// The numbers of what stays for an app that starts in the middle of its turn: the last prompt its hooks told, until its turn
	// ends, that it waits for the user, until they tell anything else or the user types in it, and that the user stopped the turn,
	// until they tell anything else.
	prompt?: number;
	asks?: number;
	stopped?: number;
	printed: number;
	// Its hooks told last that a turn ended or that it waits for the user, not that a turn started. Codex tells only ends, those of
	// its side threads too, so it never rests here: idle, it prints nothing.
	resting?: boolean;
}
interface Turn {
	readonly child: ChildProcess;
	// It may do everything but ask the user a question, as the app would answer.
	free: boolean;
}
interface Kept {
	readonly id: string;
	readonly line: string;
	readonly turn: boolean;
	readonly exit: boolean;
	// Words and output, the oldest of which go first when too much is kept.
	readonly loose: boolean;
	// What a turn asks and still waits on.
	request?: Extract<FromHost, { type: 'approve' }>;
	taken?: boolean;
}
interface Message {
	t: string;
	id: string;
	token?: string;
	file: string;
	args: string[];
	options: IPtyForkOptions & { cols: number; rows: number };
	meta: unknown;
	hook?: { id: string; token: string };
	data: string;
	cols: number;
	rows: number;
	signal?: string;
	n: number;
	answer?: HookAnswer;
	script: string;
	execPath: string;
	cwd: string;
	env: Record<string, string>;
	message: ToHost;
}
const programs = new Map<string, Program>();
const turns = new Map<string, Turn>();
const kept = new Map<number, Kept>();
const answers = new Map<number, (answer: HookAnswer) => void>();
let size = 0;
let count = 0;
let client: net.Socket | undefined;
// The app has set up everything that hears what is kept.
let ready = false;

const send = (message: object): void => void client?.write(`${JSON.stringify(message)}\n`);

const drop = (n: number): void => {
	size -= kept.get(n)?.line.length ?? 0;
	kept.delete(n);
};

const tell = (message: { t: string; id: string; message?: FromChild; [key: string]: unknown }): number => {
	const n = (count += 1);
	const line = `${JSON.stringify({ ...message, n })}\n`;
	kept.set(n, {
		id: message.id,
		line,
		turn: message.t === 'turn',
		exit: message.t === 'exit',
		loose: message.message?.type === 'event',
		...(message.message?.type === 'approve' ? { request: message.message } : {}),
	});
	size += line.length;
	if (ready) client?.write(line);
	for (const [old, item] of kept) {
		if (size <= MAXIMUM_KEPT) break;
		if (item.loose) drop(old);
	}
	return n;
};

const forget = (id: string): void => {
	const program = programs.get(id);
	programs.delete(id);
	for (const [n, item] of kept) if (item.id === id || item.id === program?.hook) drop(n);
};

const idle = (): void =>
	void setTimeout(() => {
		if (!client && programs.size + turns.size + kept.size === 0) process.exit(0);
	}, FORCE_KILL_MS + 1_000);

const start = (id: string, message: Message): void => {
	try {
		const { hook } = message;
		const pty = startPty(message.file, message.args, message.options);
		const program: Program = { pty, buffer: '', cols: message.options.cols, rows: message.options.rows, meta: message.meta, printed: Date.now(), ...(hook ? { hook: hook.id } : {}) };
		programs.set(id, program);
		if (hook) hooks.set(hook.id, hookDigest(hook.token));
		pty.onData((data) => {
			program.printed = Date.now();
			program.buffer += data;
			if (program.buffer.length > MAXIMUM_BUFFER) {
				const cut = program.buffer.length - MAXIMUM_BUFFER * 0.75;
				const line = program.buffer.indexOf('\n', cut);
				program.buffer = program.buffer.slice(line === -1 ? cut : line + 1);
			}
			send({ t: 'data', id, data });
		});
		pty.onExit(({ exitCode, signal }) => {
			program.ended = true;
			if (hook) hooks.delete(hook.id);
			if (!program.closing) tell({ t: 'exit', id, exitCode, signal });
			else {
				forget(id);
				send({ t: 'exit', id, exitCode, signal });
			}
		});
		send({ t: 'spawned', id, pid: pty.pid });
	} catch (error) {
		send({ t: 'failed', id, error: error instanceof Error ? error.message : String(error) });
	}
};

// Ends a turn's process with everything it started, and what it still asked with it; forget: the app wants nothing more of it.
const end = (id: string, forget = false): void => {
	const turn = turns.get(id);
	turns.delete(id);
	for (const [n, item] of kept) if (item.turn && item.id === id && (forget || item.request)) drop(n);
	if (turn?.child.pid) void killTree(turn.child.pid);
};

// With no app to ask, a turn that may do everything gets the yes the app would give; the app still hears of it, for its records.
const allow = (): void => {
	if (client) return;
	for (const item of kept.values()) {
		const { request } = item;
		const turn = turns.get(item.id);
		if (!request || !turn?.free || request.request.kind === 'input') continue;
		delete item.request;
		turn.child.send({ type: 'approval', requestId: request.requestId, response: { approved: true } });
	}
};

const work = (id: string, { script, execPath, cwd, env }: Message): void => {
	let child: ChildProcess;
	try {
		child = fork(script, [], { execPath, cwd, env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
	} catch (error) {
		tell({ t: 'turn', id, message: { type: 'error', message: error instanceof Error ? error.message : String(error) } });
		return;
	}
	turns.set(id, { child, free: false });
	const say = (message: FromChild): void => {
		if (turns.get(id)?.child !== child) return;
		if (message.type === 'done' || message.type === 'error' || message.type === 'exit') end(id);
		tell({ t: 'turn', id, message });
		if (message.type === 'approve') allow();
	};
	child.on('message', (message) => say(message as FromHost));
	child.on('exit', (code) => say({ type: 'exit', code }));
	child.on('error', (error) => say({ type: 'error', message: error.message }));
};

const handle = (message: Message): void => {
	const id = String(message.id);
	const program = programs.get(id);
	const running = program && !program.ended ? program : undefined;
	const turn = turns.get(id);
	if (message.t === 'ready') {
		ready = true;
		for (const { line } of kept.values()) client?.write(line);
		send({ t: 'live' });
	} else if (message.t === 'took') {
		const item = kept.get(message.n);
		if (item?.exit) forget(item.id);
		else if (item && [...programs.values()].some((other) => [other.prompt, other.asks, other.stopped].includes(message.n))) item.taken = true;
		else drop(message.n);
		answers.get(message.n)?.(message.answer ?? 202);
		answers.delete(message.n);
	} else if (message.t === 'spawn') start(id, message);
	else if (message.t === 'write' && running) {
		const data = String(message.data);
		if (typed(data)) {
			running.resting = false;
			if (running.asks) drop(running.asks);
			running.asks = undefined;
		}
		running.pty.write(data);
	} else if (message.t === 'resize' && running) {
		if (running.buffer) running.buffer += printedAt(running.cols, running.rows);
		running.pty.resize(message.cols, message.rows);
		running.cols = message.cols;
		running.rows = message.rows;
	} else if (message.t === 'kill' && running) {
		running.closing = true;
		running.pty.kill(message.signal);
		// By force when it has not gone after a while: the app that asked may be closing.
		setTimeout(() => {
			if (!running.ended) running.pty.kill('SIGKILL');
		}, FORCE_KILL_MS);
	} else if (message.t === 'run') work(id, message);
	else if (message.t === 'post' && turn) {
		if (message.message.type === 'run') turn.free = message.message.fullAccess;
		turn.child.send(message.message);
	} else if (message.t === 'end') end(id, true);
};

const server = net.createServer((socket) => {
	let known = false;
	let rest = '';
	socket.setEncoding('utf8');
	socket.on('data', (chunk: string) => {
		rest += chunk;
		if (!chunk.includes('\n')) return;
		for (let at = rest.indexOf('\n'); at !== -1; at = rest.indexOf('\n')) {
			const line = rest.slice(0, at);
			rest = rest.slice(at + 1);
			let message: Message;
			try {
				message = JSON.parse(line);
			} catch {
				socket.destroy();
				return;
			}
			if (known) {
				try {
					if (client === socket) handle(message);
				} catch {
					// What cannot be done, such as a resize of a program that has just ended, leaves the other bots' work alone.
				}
				continue;
			}
			const given = Buffer.from(String(message.token ?? ''));
			if (message.t !== 'hello' || given.length !== token.length || !timingSafeEqual(given, token)) {
				socket.destroy();
				return;
			}
			known = true;
			client?.destroy();
			client = socket;
			ready = false;
			send({
				t: 'held',
				port: listener.port,
				turns: [...new Set([...turns.keys(), ...[...kept.values()].filter((item) => item.turn).map((item) => item.id)])],
				ptys: [...programs].filter(([, item]) => !item.closing).map(([id, item]) => ({ id, pid: item.pty.pid, cols: item.cols, rows: item.rows, buffer: item.buffer, meta: item.meta })),
			});
		}
	});
	socket.on('close', () => {
		if (client !== socket) return;
		client = undefined;
		ready = false;
		allow();
		idle();
	});
	socket.on('error', () => undefined);
});

// What the programs' hooks post, answered at once but for a prompt, which can take the bot's changed notes back while the app is there.
const hook = (id: string, body: string): HookAnswer | Promise<HookAnswer> => {
	const event = /"hook_event_name":\s*"(\w+)"/.exec(body)?.[1];
	const prompt = event === 'UserPromptSubmit';
	// A command that ended is part of a turn that goes on, and no news once the app starts again.
	const command = event === 'Command' || event?.startsWith('PostToolUse') === true;
	if (command && !client) return 202;
	// The turn goes on, also when Claude Code stopped while a subagent or workflow of its still works on it.
	const goes = prompt || command || event === 'Answered' || /"type":\s*"(?:subagent|workflow)"/.test(body);
	const n = tell({ t: 'hook', id, body, at: Date.now() });
	const program = [...programs.values()].find((item) => item.hook === id);
	if (program) {
		program.resting = Boolean(event) && !goes;
		// A permission it waits for may be that of another command that runs beside the one that ended.
		if (!command) {
			if (program.asks) drop(program.asks);
			program.asks = event === 'Notification' ? n : undefined;
		}
		if (program.stopped) drop(program.stopped);
		program.stopped = event === 'Interrupt' ? n : undefined;
	}
	// Claude Code's own wake-up, when a subagent of its is done, goes on with the prompt before it.
	if (program && prompt && !/"source":\s*"system"/.test(body)) {
		if (program.prompt && kept.get(program.prompt)?.taken) drop(program.prompt);
		program.prompt = n;
	}
	// A turn that ended needs its prompt no more, once an app has heard both.
	if (program?.prompt && !goes && event !== 'Notification') {
		if (ready && kept.get(program.prompt)?.taken) drop(program.prompt);
		program.prompt = undefined;
	}
	if (!ready || !prompt) return 202;
	return new Promise<HookAnswer>((resolve) => {
		answers.set(n, resolve);
		setTimeout(resolve, ANSWER_MS, 202);
	});
};

// A Mac does not go to sleep on its own while a turn works that does not wait for the user, or a bot's program that prints in one.
setInterval(() => {
	if (process.platform !== 'darwin') return;
	const waits = new Set([...kept.values()].filter((item) => item.request).map((item) => item.id));
	if (
		[...turns.keys()].some((id) => !waits.has(id)) ||
		[...programs.values()].some((item) => item.hook && !item.ended && !item.resting && Date.now() - item.printed < AWAKE_SECONDS * 1_000)
	)
		spawn('/usr/bin/caffeinate', ['-i', '-t', String(AWAKE_SECONDS + 10)], { stdio: 'ignore' }).on('error', () => undefined);
}, AWAKE_SECONDS * 1_000);

process.title = 'kucedr-agents';
process.on('SIGHUP', () => undefined);
// Any free port: the fixed one is the app's, for the bots' webhooks.
void serveHooks(hook, 0).then(() => {
	rmSync(socketPath, { force: true });
	// Only the user can reach the socket; the programs started here keep the user's own mask.
	const mask = process.umask(0o077);
	server.listen(socketPath);
	process.umask(mask);
});
// Started for an app that connects at once; without one it does not stay.
setTimeout(idle, 30_000);
