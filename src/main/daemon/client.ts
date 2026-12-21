import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { IDisposable, IPtyForkOptions } from 'node-pty';
import type { Pty } from '../terminal/pty';

// A program the daemon runs: meta is what the app gave it to know the program by when it starts again.
export interface HeldPty {
	readonly id: string;
	readonly pid: number;
	readonly cols: number;
	readonly rows: number;
	readonly buffer: string;
	readonly meta: unknown;
}

type Exit = { exitCode: number; signal?: number };
interface Message {
	t: string;
	id: string;
	ptys: HeldPty[];
	pid: number;
	message: string;
	data: string;
	exitCode: number;
	signal?: number;
}

const CONNECT_TRIES = 30;
const CONNECT_WAIT = 100;

// The app's side of the agents daemon (see agents.ts): starts it when none runs, as Electron run as Node and detached, so
// the app's quit does not end it, and gives each program it runs there the shape of a node-pty one.
export class AgentsDaemon {
	private socket?: net.Socket;
	private readonly listeners = new Map<string, { data: Set<(data: string) => void>; exit: Set<(event: Exit) => void>; early: string[] }>();
	private readonly waiting = new Map<string, { resolve: (pid: number) => void; reject: (error: Error) => void }>();
	private connecting?: Promise<HeldPty[]>;

	constructor(
		private readonly folder: string,
		private readonly script: string
	) {}

	// The programs the daemon runs already, from an earlier start of the app; once.
	connect(): Promise<HeldPty[]> {
		this.connecting ??= this.open();
		return this.connecting;
	}

	async spawn(id: string, file: string, args: string[], options: IPtyForkOptions, meta: unknown): Promise<Pty> {
		await this.connect();
		// Listened to before it starts, so no output is missed.
		const pty = this.pty(id, 0);
		try {
			pty.pid = await new Promise<number>((resolve, reject) => {
				this.waiting.set(id, { resolve, reject });
				this.send({ t: 'spawn', id, file, args, options, meta });
			});
		} catch (error) {
			this.listeners.delete(id);
			throw error;
		}
		return pty;
	}

	// A program the daemon runs, as a node-pty one; its output until the first listener comes is kept for that one.
	pty(id: string, pid: number): Pty & { pid: number } {
		const listeners = { data: new Set<(data: string) => void>(), exit: new Set<(event: Exit) => void>(), early: [] as string[] };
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
			onExit: on(listeners.exit),
			write: (data) => this.send({ t: 'write', id, data: String(data) }),
			resize: (cols, rows) => this.send({ t: 'resize', id, cols, rows }),
			kill: (signal) => this.send({ t: 'kill', id, ...(signal ? { signal } : {}) }),
		};
	}

	// Leaves the daemon and its programs running.
	disconnect(): void {
		this.socket?.destroy();
	}

	private async open(): Promise<HeldPty[]> {
		mkdirSync(this.folder, { recursive: true, mode: 0o700 });
		const socketPath = path.join(this.folder, 'agents.sock');
		const tokenPath = path.join(this.folder, 'agents.token');
		let socket = await this.reach(socketPath).catch(() => undefined);
		let token: string;
		if (socket) token = readFileSync(tokenPath, 'utf8').trim();
		else {
			token = randomBytes(32).toString('hex');
			writeFileSync(tokenPath, token, { mode: 0o600 });
			spawn(process.execPath, [this.script, socketPath, tokenPath], {
				detached: true,
				stdio: 'ignore',
				env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
			}).unref();
			for (let tries = 0; !socket && tries < CONNECT_TRIES; tries += 1) {
				await new Promise((resolve) => setTimeout(resolve, CONNECT_WAIT));
				socket = await this.reach(socketPath).catch(() => undefined);
			}
			if (!socket) throw new Error('The agents daemon did not start.');
		}
		this.socket = socket;
		return new Promise<HeldPty[]>((resolve, reject) => {
			let rest = '';
			let held: ((ptys: HeldPty[]) => void) | undefined = resolve;
			socket.setEncoding('utf8');
			socket.on('data', (chunk: string) => {
				rest += chunk;
				for (let end = rest.indexOf('\n'); end !== -1; end = rest.indexOf('\n')) {
					const message = JSON.parse(rest.slice(0, end)) as Message;
					rest = rest.slice(end + 1);
					if (message.t === 'held') {
						held?.(message.ptys);
						held = undefined;
					} else this.receive(message);
				}
			});
			// The daemon is gone, and its programs with it.
			socket.on('close', () => {
				if (held) reject(new Error('The agents daemon refused the app.'));
				const gone = [...this.listeners.values()];
				this.listeners.clear();
				for (const { exit } of gone) for (const listener of exit) listener({ exitCode: 1, signal: 9 });
				for (const { reject: fail } of this.waiting.values()) fail(new Error('The agents daemon closed.'));
				this.waiting.clear();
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
			this.waiting.get(id)?.reject(new Error(message.message));
			this.waiting.delete(id);
		} else if (message.t === 'data') {
			const listeners = this.listeners.get(id);
			if (listeners?.data.size) for (const listener of listeners.data) listener(message.data);
			else listeners?.early.push(message.data);
		}
		else if (message.t === 'exit') {
			const listeners = this.listeners.get(id);
			this.listeners.delete(id);
			for (const listener of listeners?.exit ?? []) listener({ exitCode: message.exitCode, ...(message.signal ? { signal: message.signal } : {}) });
		}
	}

	private send(message: object): void {
		this.socket?.write(`${JSON.stringify(message)}\n`);
	}
}
