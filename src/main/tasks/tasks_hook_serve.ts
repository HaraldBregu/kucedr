import http from 'node:http';
import { HOOK_TIMEOUT_MS } from './tasks_limits';
import { fixedPort } from './tasks_hook_fixed';
import { hookHandle, type HookRun } from './tasks_hook_handle';
import { listener } from './tasks_hook_state';

export function serveHooks(run: HookRun, wanted = fixedPort()): Promise<number> {
	if (listener.ready) return listener.ready;
	const server = http.createServer(
		{ requestTimeout: HOOK_TIMEOUT_MS, headersTimeout: HOOK_TIMEOUT_MS, keepAliveTimeout: 1 },
		hookHandle(run)
	);
	listener.server = server;
	listener.ready = new Promise<number>((resolve, reject) => {
		const fail = (error: Error): void => {
			if (listener.server === server) {
				listener.server = undefined;
				listener.ready = undefined;
			}
			reject(error);
		};
		server.once('error', (error: NodeJS.ErrnoException) => {
			if (error.code !== 'EADDRINUSE') return fail(error);
			server.once('error', fail);
			server.listen(0, '127.0.0.1');
		});
		server.once('listening', () => {
			const address = server.address();
			listener.port = typeof address === 'object' && address ? address.port : undefined;
			resolve(listener.port!);
		});
		server.listen(wanted, '127.0.0.1');
	});
	return listener.ready;
}
