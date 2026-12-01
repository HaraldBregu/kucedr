import path from 'node:path';
import { app, utilityProcess, type UtilityProcess } from 'electron';
import { DRIVER_ENV } from './env';

let child: UtilityProcess | undefined;
let next = 0;
const waiting = new Map<number, { resolve: (reply: DriverReply) => void; reject: (error: Error) => void }>();

export interface DriverReply {
	readonly text: string;
	readonly isError: boolean;
}

function start(): UtilityProcess {
	const started = utilityProcess.fork(path.resolve(app.getAppPath(), 'out/main/computer.js'), [], {
		serviceName: 'Kucedr desktop driver',
		env: { ...process.env, ...DRIVER_ENV },
	});
	started.on('message', (reply: DriverReply & { id: number }) => {
		waiting.get(reply.id)?.resolve(reply);
		waiting.delete(reply.id);
	});
	started.on('exit', () => {
		if (child === started) child = undefined;
		for (const { reject } of waiting.values()) reject(new Error('The desktop driver stopped.'));
		waiting.clear();
	});
	return started;
}

// One call to the desktop driver, started on first use. Stop (the signal) ends the call at once:
// the driver is stopped, so nothing it was doing goes on.
export function driverCall(tool: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<DriverReply> {
	signal?.throwIfAborted();
	child ??= start();
	const id = ++next;
	const running = child;
	return new Promise<DriverReply>((resolve, reject) => {
		const abort = (): void => {
			waiting.delete(id);
			running.kill();
			reject(signal?.reason instanceof Error ? signal.reason : new Error('Stopped.'));
		};
		signal?.addEventListener('abort', abort, { once: true });
		const done = <T>(settle: (value: T) => void) => (value: T): void => {
			signal?.removeEventListener('abort', abort);
			settle(value);
		};
		waiting.set(id, { resolve: done(resolve), reject: done(reject) });
		running.postMessage({ id, tool, args });
	});
}

export function stopDriver(): void {
	child?.kill();
	child = undefined;
}
