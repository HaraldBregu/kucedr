import { utilityProcess, type UtilityProcess } from 'electron';
import { requireComputerUse } from './enabled';
import { DRIVER_ENV } from './env';
import { releaseComputer } from './lease';
import { workerPath } from '../shared/worker_path';

let child: UtilityProcess | undefined;
let next = 0;
const waiting = new Map<
	number,
	{ owner: UtilityProcess; resolve: (reply: DriverReply) => void; reject: (error: Error) => void }
>();

// One driver session for the app, so coordinates read off a screenshot map back to the screen.
export const DRIVER_SESSION = 'kucedr';

export const driverPid = (): number | undefined => child?.pid;

export interface DriverReply {
	readonly text: string;
	readonly isError: boolean;
	readonly images?: readonly { readonly mimeType: string; readonly base64: string }[];
	readonly json?: string;
}

function start(): UtilityProcess {
	const inherited = Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('CUA_'));
	const started = utilityProcess.fork(workerPath('computer'), [], {
		serviceName: 'Kucedr desktop driver',
		env: { ...Object.fromEntries(inherited), ...DRIVER_ENV },
	});
	started.on('message', (reply: DriverReply & { id: number }) => {
		waiting.get(reply.id)?.resolve(reply);
		waiting.delete(reply.id);
	});
	started.on('exit', () => {
		if (child === started) child = undefined;
		for (const [id, { owner, reject }] of waiting) {
			if (owner !== started) continue;
			waiting.delete(id);
			reject(new Error('The desktop driver stopped.'));
		}
	});
	return started;
}

// One call to the desktop driver, started on first use. Stop (the signal) ends the call at once:
// the driver is stopped, so nothing it was doing goes on.
export function driverCall(tool: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<DriverReply> {
	signal?.throwIfAborted();
	requireComputerUse();
	child ??= start();
	const id = ++next;
	const running = child;
	return new Promise<DriverReply>((resolve, reject) => {
		const abort = (): void => {
			waiting.delete(id);
			if (child === running) child = undefined;
			running.kill();
			reject(signal?.reason instanceof Error ? signal.reason : new Error('Stopped.'));
		};
		signal?.addEventListener('abort', abort, { once: true });
		const done = <T>(settle: (value: T) => void) => (value: T): void => {
			signal?.removeEventListener('abort', abort);
			settle(value);
		};
		waiting.set(id, { owner: running, resolve: done(resolve), reject: done(reject) });
		running.postMessage({ id, tool, args });
	});
}

export function stopDriver(): void {
	child?.kill();
	child = undefined;
	releaseComputer();
}
