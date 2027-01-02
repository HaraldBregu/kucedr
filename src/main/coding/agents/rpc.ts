import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { phrase } from '../../phrase';

export type Params = Record<string, unknown>;

export interface Rpc {
	request<T = unknown>(method: string, params?: Params): Promise<T>;
	notify(method: string, params?: Params): void;
	onNotification?: (method: string, params: Params) => void;
	onRequest?: (method: string, params: Params) => Promise<unknown>;
	/** Settles with the reason once the program exits or the connection closes. */
	readonly closed: Promise<Error>;
	close(): void;
}

// JSON-RPC with a program over its standard input and output, one message per line, as
// `codex app-server` speaks it.
export function rpc(
	executable: string,
	args: readonly string[],
	options: { readonly cwd: string; readonly env: Record<string, string>; readonly name: string }
): Rpc {
	const child = spawn(executable, args, { cwd: options.cwd, env: options.env, stdio: 'pipe', windowsHide: true });
	const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
	let sequence = 0;
	let failure: Error | undefined;
	let stderr = '';
	let settle!: (error: Error) => void;
	const closed = new Promise<Error>((resolve) => (settle = resolve));
	const fail = (error: Error): void => {
		if (failure) return;
		failure = error;
		for (const { reject } of pending.values()) reject(error);
		pending.clear();
		settle(error);
	};
	const write = (message: unknown): void => {
		if (!failure) child.stdin.write(`${JSON.stringify(message)}\n`);
	};
	child.stderr.on('data', (data: Buffer) => {
		stderr = (stderr + data.toString()).slice(-4000);
	});
	child.on('error', fail);
	child.stdin.on('error', fail);
	child.on('exit', (code) => fail(new Error(phrase('agentExited', { name: options.name, code: code ?? phrase('exitSignal'), detail: stderr.trim() }).trim())));
	const connection: Rpc = {
		request: <T>(method: string, params: Params = {}) =>
			new Promise<T>((resolve, reject) => {
				if (failure) return reject(failure);
				const id = ++sequence;
				pending.set(id, { resolve: (value) => resolve(value as T), reject });
				write({ id, method, params });
			}),
		notify: (method, params = {}) => write({ method, params }),
		closed,
		close: () => {
			fail(new Error(phrase('agentConnectionClosed', { name: options.name })));
			child.kill();
		},
	};
	createInterface({ input: child.stdout }).on('line', (line) => {
		let message: { id?: number; method?: string; params?: Params; result?: unknown; error?: { message?: string } };
		try {
			message = JSON.parse(line);
		} catch {
			return;
		}
		if (message.method && message.id !== undefined) {
			const id = message.id;
			const answer = connection.onRequest?.(message.method, message.params ?? {}) ?? Promise.reject(new Error(`Unsupported request ${message.method}.`));
			void answer.then(
				(result) => write({ id, result }),
				(error: unknown) => write({ id, error: { code: -32603, message: error instanceof Error ? error.message : String(error) } })
			);
		} else if (message.method) connection.onNotification?.(message.method, message.params ?? {});
		else if (message.id !== undefined) {
			const waiting = pending.get(message.id);
			pending.delete(message.id);
			if (message.error) waiting?.reject(new Error(message.error.message ?? phrase('agentRequestFailed', { name: options.name })));
			else waiting?.resolve(message.result);
		}
	});
	return connection;
}
