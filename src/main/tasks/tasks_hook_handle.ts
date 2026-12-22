import type { IncomingMessage, ServerResponse } from 'node:http';
import { hookAccept } from './tasks_hook_accept';
import { hookBody } from './tasks_hook_body';
import { hookLimited } from './tasks_hook_limited';
import { TERMINAL_HOOK_MAX_BODY } from './tasks_limits';
import { HOOK_PATH, TERMINAL_HOOK_PREFIX } from '../../shared/hook';
import { hooks, listener, type HookAnswer } from './tasks_hook_state';

export type HookRun = (id: string, body: string) => HookAnswer | Promise<HookAnswer>;

export function hookHandle(run: HookRun) {
	return (request: IncomingMessage, response: ServerResponse): void => {
		const reply = (answer: HookAnswer): void => {
			if (response.headersSent) return;
			if (typeof answer === 'number') {
				response.writeHead(answer, { 'Content-Length': '0', Connection: 'close' });
				response.end();
				return;
			}
			const json = JSON.stringify(answer.json);
			response.writeHead(answer.status, {
				'Content-Type': 'application/json',
				'Content-Length': Buffer.byteLength(json),
				Connection: 'close',
				...(answer.retryAfter === undefined ? {} : { 'Retry-After': answer.retryAfter }),
			});
			response.end(json);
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
		// A coding agent's MCP client opens a stream of its own when it can, and goes without one on a 405.
		if (request.method === 'GET' && request.url?.startsWith(`${HOOK_PATH}${TERMINAL_HOOK_PREFIX}`)) return reply(405);
		if (!id) return reply(status);
		// A bot's terminal chat (terminal/bot.ts) posts every turn its program starts and ends, at times with the whole thread, and a
		// bot's coding agent every call of a tool of the app's.
		const terminal = id.startsWith(TERMINAL_HOOK_PREFIX);
		if (!terminal && hookLimited(id, Date.now())) return reply(429);
		const type = (request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
		if (type !== 'application/json' && !type.startsWith('text/')) return reply(415);
		hookBody(request, terminal ? TERMINAL_HOOK_MAX_BODY : undefined).then(
			(body) => Promise.resolve(run(id, body)).then(reply, () => reply(500)),
			(code: number) => {
				reply(code);
				if (code === 413) request.destroy();
			}
		);
	};
}
