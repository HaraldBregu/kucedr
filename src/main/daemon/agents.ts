import { timingSafeEqual } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import { spawn, type IPty, type IPtyForkOptions } from 'node-pty';

// The agents daemon: the bots' terminal programs run here, apart from the app, so they go on when it quits or updates. The app
// talks to it over a socket, one line of JSON a message, after the token from a file only the user can read; one app at a
// time, a new one takes over. It keeps each program's latest output for the app to show again, and ends once no program runs
// and no app is connected.
// ponytail: a program's output is kept from a line start, without the terminal modes set before it; the app's own buffer keeps them.
const [socketPath, tokenPath] = process.argv.slice(2);
const token = Buffer.from(readFileSync(tokenPath, 'utf8').trim());
const MAXIMUM_BUFFER = 1024 * 1024;

interface Held {
	readonly pty: IPty;
	buffer: string;
	cols: number;
	rows: number;
	readonly meta: unknown;
}
interface Message {
	t: string;
	id: string;
	token?: string;
	file: string;
	args: string[];
	options: IPtyForkOptions & { cols: number; rows: number };
	meta: unknown;
	data: string;
	cols: number;
	rows: number;
	signal?: string;
}
const held = new Map<string, Held>();
let client: net.Socket | undefined;

const send = (message: object): void => void client?.write(`${JSON.stringify(message)}\n`);

const idle = (): void => {
	if (client || held.size > 0) return;
	server.close();
	process.exit(0);
};

const handle = (message: Message): void => {
	const id = String(message.id);
	const item = held.get(id);
	if (message.t === 'spawn') {
		try {
			const pty = spawn(message.file, message.args, message.options);
			const entry: Held = { pty, buffer: '', cols: message.options.cols, rows: message.options.rows, meta: message.meta };
			held.set(id, entry);
			pty.onData((data) => {
				entry.buffer += data;
				if (entry.buffer.length > MAXIMUM_BUFFER) {
					const line = entry.buffer.indexOf('\n', entry.buffer.length - MAXIMUM_BUFFER);
					entry.buffer = entry.buffer.slice(line === -1 ? -MAXIMUM_BUFFER : line + 1);
				}
				send({ t: 'data', id, data });
			});
			pty.onExit(({ exitCode, signal }) => {
				held.delete(id);
				send({ t: 'exit', id, exitCode, signal });
				idle();
			});
			send({ t: 'spawned', id, pid: pty.pid });
		} catch (error) {
			send({ t: 'failed', id, message: error instanceof Error ? error.message : String(error) });
		}
	} else if (message.t === 'write') item?.pty.write(String(message.data));
	else if (message.t === 'resize' && item) {
		item.pty.resize(message.cols, message.rows);
		item.cols = message.cols;
		item.rows = message.rows;
	} else if (message.t === 'kill') {
		try {
			item?.pty.kill(message.signal);
		} catch {
			// Gone already; its exit tells the app.
		}
	}
};

const server = net.createServer((socket) => {
	let known = false;
	let rest = '';
	socket.setEncoding('utf8');
	socket.on('data', (chunk: string) => {
		rest += chunk;
		for (let end = rest.indexOf('\n'); end !== -1; end = rest.indexOf('\n')) {
			const line = rest.slice(0, end);
			rest = rest.slice(end + 1);
			let message: Message;
			try {
				message = JSON.parse(line);
			} catch {
				socket.destroy();
				return;
			}
			if (known) {
				handle(message);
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
			send({ t: 'held', ptys: [...held].map(([id, item]) => ({ id, pid: item.pty.pid, cols: item.cols, rows: item.rows, buffer: item.buffer, meta: item.meta })) });
		}
	});
	socket.on('close', () => {
		if (client !== socket) return;
		client = undefined;
		idle();
	});
	socket.on('error', () => undefined);
});

process.title = 'kucedr-agents';
process.umask(0o077);
process.on('SIGHUP', () => undefined);
rmSync(socketPath, { force: true });
server.listen(socketPath);
// Started for an app that connects at once; without one it does not stay.
setTimeout(idle, 30_000).unref();
