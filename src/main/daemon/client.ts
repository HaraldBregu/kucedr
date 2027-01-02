import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { IDisposable, IPtyForkOptions } from 'node-pty';
import type { FromChild, HostChild } from '../coding/host/protocol';
import type { HookAnswer } from '../tasks/tasks_hook_state';
import type { Pty } from '../terminal/pty';
import { phrase } from '../phrase';

// A program the daemon runs: meta is what the app gave it to know the program by when it starts again.
export interface HeldPty {
	readonly id: string;
	readonly pid: number;
	readonly cols: number;
	readonly rows: number;
	buffer: string;
	readonly meta: unknown;
}

type Exit = { exitCode: number; signal?: number };
type Heard = (id: string, body: string, at: number) => HookAnswer | Promise<HookAnswer>;
interface Listeners {
	readonly data: Set<(data: string) => void>;
	readonly exit: Set<(event: Exit) => void>;
	// Output and an exit that came before anyone listened.
	readonly early: string[];
	gone?: () => void;
}
interface Turn {
	heard?: (message: FromChild) => void;
	// What came before anyone listened.
	readonly early: Pick<Message, 'n' | 'message'>[];
	// The numbers of what it asks, by request, taken once answered.
	readonly requests: Map<string, number>;
}
interface Message {
	t: string;
	id: string;
	n?: number;
	ptys: HeldPty[];
	turns?: string[];
	port?: number;
	pid: number;
	error: string;
	data: string;
	exitCode: number;
	signal?: number;
	body: string;
	at: number;
	message: FromChild;
}

const CONNECT_TRIES = 30;
const CONNECT_WAIT = 100;
const ANSWER_WAIT = 10_000;

// The app's side of the agents daemon (see agents.ts): starts it when none runs, as Electron run as Node and detached, so
// the app's quit does not end it, gives each program it runs there the shape of a node-pty one, and each coding agent's turn
// that of a utility process.
export class AgentsDaemon {
	private socket?: net.Socket;
	private connecting?: Promise<readonly HeldPty[]>;
	private closed = false;
	private hook?: Heard;
	private live?: () => void;
	private readonly listeners = new Map<string, Listeners>();
	private readonly waiting = new Map<string, { resolve: (pid: number) => void; reject: (error: Error) => void }>();
	private readonly turns = new Map<string, Turn>();
	// Where it takes the hooks of its programs; an earlier version's daemon takes none.
	port?: number;
	// The turns it had when the app connected, begun before the app closed.
	left: readonly string[] = [];

	// name: of its socket and token, one for each version of what is said over them, so an earlier version's daemon runs on beside
	// this one until its programs end. script: the daemon's; without it only one that runs already is reached.
	constructor(
		private readonly folder: string,
		private readonly name: string,
		private readonly script?: string
	) {}

	// The programs the daemon runs from an earlier start of the app; a daemon that went away is started again.
	connect(): Promise<readonly HeldPty[]> {
		if (this.closed) return Promise.reject(new Error(phrase('appIsClosing')));
		this.connecting ??= this.open().catch((error: unknown) => {
			this.connecting = undefined;
			throw error;
		});
		return this.connecting;
	}

	runs(): Promise<boolean> {
		return this.reach(path.join(this.folder, `${this.name}.sock`)).then(
			(socket) => {
				socket.destroy();
				return true;
			},
			() => false
		);
	}

	// Everything that hears the daemon's programs is set up: what it kept for the app comes now, in order; done once it all has.
	ready(hook: Heard): Promise<void> {
		this.hook = hook;
		if (!this.port) return Promise.resolve();
		return new Promise((resolve) => {
			this.live = resolve;
			this.send({ t: 'ready' });
		});
	}

	// hook: the id its hooks post under, and their token.
	async spawn(id: string, file: string, args: string[], options: IPtyForkOptions, meta: unknown, hook?: { readonly id: string; readonly token: string }): Promise<Pty> {
		await this.connect();
		// Listened to before it starts, so no output is missed.
		const pty = this.pty(id, 0);
		try {
			pty.pid = await new Promise<number>((resolve, reject) => {
				this.waiting.set(id, { resolve, reject });
				this.send({ t: 'spawn', id, file, args, options, meta, ...(hook ? { hook: { id: hook.id, token: hook.token } } : {}) });
			});
		} catch (error) {
			this.listeners.delete(id);
			throw error;
		}
		return pty;
	}

	// A program the daemon runs, as a node-pty one; what it says until the first listener comes is kept for that one.
	pty(id: string, pid: number): Pty & { pid: number } {
		const listeners: Listeners = this.listeners.get(id) ?? { data: new Set(), exit: new Set(), early: [] };
		this.listeners.set(id, listeners);
		const on =
			<T>(set: Set<(value: T) => void>) =>
			(listener: (value: T) => void): IDisposable => {
				set.add(listener);
				return { dispose: () => set.delete(listener) };
			};
		return {
			pid,
			onData: (listener) => {
				const disposable = on(listeners.data)(listener);
				for (const data of listeners.early.splice(0)) listener(data);
				return disposable;
			},
			onExit: (listener) => {
				const disposable = on(listeners.exit)(listener);
				if (listeners.gone) queueMicrotask(listeners.gone);
				return disposable;
			},
			write: (data) => this.send({ t: 'write', id, data: String(data) }),
			resize: (cols, rows) => this.send({ t: 'resize', id, cols, rows }),
			kill: (signal) => this.send({ t: 'kill', id, ...(signal ? { signal } : {}) }),
		};
	}

	// The turns it runs, or ran to an end not told yet.
	get held(): readonly string[] {
		return [...this.turns.keys()];
	}

	holds(id: string): boolean {
		return this.turns.has(id);
	}

	// A coding agent's turn as a process of the daemon's, started there; without start the one it has under the id already.
	turn(id: string, start?: { readonly script: string; readonly cwd: string; readonly env: Record<string, string> }): HostChild {
		const turn: Turn = this.turns.get(id) ?? { early: [], requests: new Map() };
		if (start) {
			this.turns.set(id, turn);
			// The app may have moved since the daemon started.
			this.send({ t: 'run', id, ...start, execPath: process.execPath });
		} else if (!this.turns.has(id)) turn.early.push({ message: { type: 'exit', code: null } });
		return {
			listen: (heard) => {
				turn.heard = heard;
				for (const message of turn.early.splice(0)) this.tell(turn, message);
			},
			post: (message) => {
				if (message.type === 'approval') {
					this.took(turn.requests.get(message.requestId));
					turn.requests.delete(message.requestId);
				}
				this.send({ t: 'post', id, message });
			},
			end: () => {
				if (this.turns.get(id) !== turn) return;
				this.turns.delete(id);
				this.send({ t: 'end', id });
			},
		};
	}

	// Leaves the daemon and what it runs going, and tells nobody here of an end.
	disconnect(): void {
		this.socket?.end();
		this.closed = true;
	}

	private async open(): Promise<readonly HeldPty[]> {
		const socketPath = path.join(this.folder, `${this.name}.sock`);
		const tokenPath = path.join(this.folder, `${this.name}.token`);
		let socket = await this.reach(socketPath).catch(() => undefined);
		let token: string;
		if (socket) token = readFileSync(tokenPath, 'utf8').trim();
		else {
			if (!this.script) return [];
			mkdirSync(this.folder, { recursive: true, mode: 0o700 });
			token = randomBytes(32).toString('hex');
			writeFileSync(tokenPath, token, { mode: 0o600 });
			const started = spawn(process.execPath, [this.script, socketPath, tokenPath], {
				detached: true,
				stdio: 'ignore',
				env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
			});
			started.unref();
			for (let tries = 0; !socket && tries < CONNECT_TRIES; tries += 1) {
				await new Promise((resolve) => setTimeout(resolve, CONNECT_WAIT));
				socket = await this.reach(socketPath).catch(() => undefined);
			}
			if (!socket) {
				// The next try starts another, and one that came up late would run beside it.
				started.kill();
				throw new Error(phrase('daemonNotStarted'));
			}
		}
		this.socket = socket;
		return new Promise<readonly HeldPty[]>((resolve, reject) => {
			let rest = '';
			const timer = setTimeout(() => socket.destroy(), ANSWER_WAIT);
			socket.setEncoding('utf8');
			socket.on('data', (chunk: string) => {
				if (this.closed) return;
				rest += chunk;
				if (!chunk.includes('\n')) return;
				for (let end = rest.indexOf('\n'); end !== -1; end = rest.indexOf('\n')) {
					const message = JSON.parse(rest.slice(0, end)) as Message;
					rest = rest.slice(end + 1);
					if (message.t !== 'held') {
						this.receive(message);
						continue;
					}
					clearTimeout(timer);
					this.port = message.port;
					this.left = message.turns ?? [];
					for (const id of this.left) this.turns.set(id, { early: [], requests: new Map() });
					// What a program prints next can be in this very chunk.
					for (const { id, pid } of message.ptys) this.pty(id, pid);
					resolve(message.ptys);
					// Started again after it went away: the listeners are the same.
					if (this.hook) this.send({ t: 'ready' });
				}
			});
			// The daemon is gone, and what it ran with it.
			socket.on('close', () => {
				clearTimeout(timer);
				if (this.closed) return;
				reject(new Error(phrase('daemonNoAnswer')));
				this.connecting = undefined;
				this.socket = undefined;
				this.port = undefined;
				for (const id of [...this.listeners.keys()]) this.exited(id, { exitCode: 1, signal: 9 });
				for (const { reject: fail } of this.waiting.values()) fail(new Error(phrase('daemonClosed')));
				this.waiting.clear();
				const turns = [...this.turns.values()];
				this.turns.clear();
				for (const { heard } of turns) heard?.({ type: 'exit', code: null });
				this.live?.();
			});
			socket.on('error', () => undefined);
			this.send({ t: 'hello', token });
		});
	}

	private reach(socketPath: string): Promise<net.Socket> {
		return new Promise((resolve, reject) => {
			const socket = net.connect(socketPath);
			socket.once('connect', () => resolve(socket));
			socket.once('error', reject);
		});
	}

	private receive(message: Message): void {
		const id = String(message.id);
		if (message.t === 'spawned') {
			this.waiting.get(id)?.resolve(message.pid);
			this.waiting.delete(id);
		} else if (message.t === 'failed') {
			this.waiting.get(id)?.reject(new Error(message.error));
			this.waiting.delete(id);
		} else if (message.t === 'data') {
			const listeners = this.listeners.get(id);
			if (listeners?.data.size) for (const listener of listeners.data) listener(message.data);
			else listeners?.early.push(message.data);
		} else if (message.t === 'exit') {
			this.exited(id, { exitCode: message.exitCode, ...(message.signal ? { signal: message.signal } : {}) }, message.n);
		} else if (message.t === 'turn') {
			const turn = this.turns.get(id);
			if (!turn) this.took(message.n);
			else if (turn.heard) this.tell(turn, message);
			else turn.early.push(message);
		} else if (message.t === 'hook') {
			const took = (answer: HookAnswer): void => this.took(message.n, answer);
			// Heard at once, so a turn a program ended counts before its exit.
			new Promise<HookAnswer>((resolve) => resolve(this.hook?.(id, message.body, message.at) ?? 404)).then(took, () => took(500));
		} else if (message.t === 'live') this.live?.();
	}

	private exited(id: string, event: Exit, n?: number): void {
		const listeners = this.listeners.get(id);
		this.listeners.delete(id);
		const gone = (): void => {
			if (listeners) listeners.gone = undefined;
			for (const listener of listeners?.exit ?? []) listener(event);
			this.took(n);
		};
		if (!listeners || listeners.exit.size) gone();
		else listeners.gone = gone;
	}

	private tell(turn: Turn, { n, message }: Pick<Message, 'n' | 'message'>): void {
		if (message.type === 'approve' && n !== undefined) turn.requests.set(message.requestId, n);
		turn.heard!(message);
		if (message.type !== 'approve') this.took(n);
	}

	// The daemon keeps a numbered message until this.
	private took(n: number | undefined, answer?: HookAnswer): void {
		if (n !== undefined) this.send({ t: 'took', n, ...(answer === undefined ? {} : { answer }) });
	}

	private send(message: object): void {
		if (!this.closed) this.socket?.write(`${JSON.stringify(message)}\n`);
	}
}
