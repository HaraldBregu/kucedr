import type { IncomingMessage, ServerResponse } from 'node:http';
import { hookAccept } from './tasks_hook_accept';
import { hookBody } from './tasks_hook_body';
import { hookLimited } from './tasks_hook_limited';
import { hooks, listener } from './tasks_hook_state';

export type HookRun = (id: string, body: string) => number;

export function hookHandle(run: HookRun) {
	return (request: IncomingMessage, response: ServerResponse): void => {
		const reply = (status: number): void => {
			if (response.headersSent) return;
			response.writeHead(status, { 'Content-Length': '0', Connection: 'close' });
			response.end();
		};
		const { status, id } = hookAccept(
			{
				method: request.method,
				url: request.url,
				host: request.headers.host,
				authorization: request.headers.authorization,
			},
			listener.port,
			hooks
		);
		if (!id) return reply(status);
		if (hookLimited(id, Date.now())) return reply(429);
		const type = (request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
		if (type !== 'application/json' && !type.startsWith('text/')) return reply(415);
		hookBody(request).then(
			(body) => reply(run(id, body)),
			(code: number) => {
				reply(code);
				if (code === 413) request.destroy();
			}
		);
	};
}
