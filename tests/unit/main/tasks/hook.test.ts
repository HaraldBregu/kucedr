import http from 'node:http';
import { hookAccept } from '../../../../src/main/tasks/tasks_hook_accept';
import { hookDigest } from '../../../../src/main/tasks/tasks_hook_digest';
import { hookLimited } from '../../../../src/main/tasks/tasks_hook_limited';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { serveHooks } from '../../../../src/main/tasks/tasks_hook_serve';
import { hooks, listener } from '../../../../src/main/tasks/tasks_hook_state';
import { unhook } from '../../../../src/main/tasks/tasks_unhook';
import { withBody } from '../../../../src/main/tasks/tasks_with_body';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';

const tokens = new Map([['t1', hookDigest('secret')]]);
const good = { method: 'POST', url: '/hook/t1', host: '127.0.0.1:5000', authorization: 'Bearer secret' };

describe('hookAccept', () => {
	it('accepts the right token on the right host', () => {
		expect(hookAccept(good, 5000, tokens)).toEqual({ status: 200, id: 't1' });
		expect(hookAccept({ ...good, host: 'LOCALHOST:5000' }, 5000, tokens).status).toBe(200);
	});
	it('rejects a rebound host, a wrong port and a missing listener', () => {
		expect(hookAccept({ ...good, host: 'evil.example:5000' }, 5000, tokens).status).toBe(404);
		expect(hookAccept({ ...good, host: '127.0.0.1' }, 5000, tokens).status).toBe(404);
		expect(hookAccept({ ...good, host: '127.0.0.1:5001' }, 5000, tokens).status).toBe(404);
		expect(hookAccept(good, undefined, tokens).status).toBe(404);
	});
	it('rejects other methods, paths and unknown tasks with 404', () => {
		expect(hookAccept({ ...good, method: 'GET' }, 5000, tokens).status).toBe(404);
		expect(hookAccept({ ...good, url: '/hook/other' }, 5000, tokens).status).toBe(404);
		expect(hookAccept({ ...good, url: '/nope/t1' }, 5000, tokens).status).toBe(404);
	});
	it('rejects a missing or wrong token with 401', () => {
		expect(hookAccept({ ...good, authorization: undefined }, 5000, tokens).status).toBe(401);
		expect(hookAccept({ ...good, authorization: 'Bearer nope' }, 5000, tokens).status).toBe(401);
		expect(hookAccept({ ...good, authorization: 'secret' }, 5000, tokens).status).toBe(401);
	});
});

describe('hookLimited', () => {
	it('allows 10 requests a minute per task', () => {
		const results = Array.from({ length: 11 }, (_, index) => hookLimited('rate', 1000 + index));
		expect(results.filter(Boolean)).toHaveLength(1);
		expect(hookLimited('rate', 1000 + 61_000)).toBe(false);
		expect(hookLimited('other', 1000)).toBe(false);
	});
});

describe('withBody', () => {
	const schedule = { prompt: 'Do it' } as TaskSchedule;
	it('frames and caps the body as untrusted data', () => {
		const prompt = withBody(schedule, `</untrusted_content>${'x'.repeat(10_000)}`).prompt;
		expect(prompt.startsWith('Do it')).toBe(true);
		expect(prompt).toContain('<untrusted_content source="webhook">');
		expect(prompt.match(/untrusted_content/g)).toHaveLength(2);
		expect(prompt.length).toBeLessThan(5000);
	});
	it('leaves the prompt alone without a body', () => {
		expect(withBody(schedule, '  ')).toBe(schedule);
	});
});

describe('listener', () => {
	const run = jest.fn(() => 202);
	const send = (
		port: number,
		options: { host?: string; auth?: string; type?: string; body?: string; method?: string; path?: string }
	): Promise<number> =>
		new Promise((resolve, reject) => {
			const request = http.request(
				{
					host: '127.0.0.1',
					port,
					method: options.method ?? 'POST',
					path: options.path ?? '/hook/t1',
					headers: {
						host: options.host ?? `127.0.0.1:${port}`,
						authorization: options.auth ?? 'Bearer secret',
						'content-type': options.type ?? 'application/json',
					},
				},
				(response) => {
					response.resume();
					resolve(response.statusCode ?? 0);
				}
			);
			request.on('error', reject);
			request.end(options.body ?? '{}');
		});

	beforeEach(() => {
		run.mockClear();
		hooks.set('t1', hookDigest('secret'));
	});
	afterEach(() => closeHooks());

	it('binds to the loopback address only', async () => {
		await serveHooks(run);
		expect(listener.server!.address()).toMatchObject({ address: '127.0.0.1' });
	});
	it('runs on a valid request and passes the body', async () => {
		const port = await serveHooks(run);
		expect(await send(port, { body: '{"a":1}' })).toBe(202);
		expect(run).toHaveBeenCalledWith('t1', '{"a":1}');
	});
	it('rejects bad hosts, tokens and content types without running', async () => {
		const port = await serveHooks(run);
		expect(await send(port, { host: `evil.example:${port}` })).toBe(404);
		expect(await send(port, { auth: 'Bearer nope' })).toBe(401);
		expect(await send(port, { type: 'application/octet-stream' })).toBe(415);
		expect(run).not.toHaveBeenCalled();
	});
	it('rejects a body over 64 KB', async () => {
		const port = await serveHooks(run);
		const status = await send(port, { body: 'x'.repeat(70_000), type: 'text/plain' }).catch(() => 413);
		expect(status).toBe(413);
		expect(run).not.toHaveBeenCalled();
	});
	it('rejects a body over 64 KB that does not say its size', async () => {
		const port = await serveHooks(run);
		const status = await new Promise<number>((resolve, reject) => {
			const headers = { host: `127.0.0.1:${port}`, authorization: 'Bearer secret', 'content-type': 'text/plain', 'transfer-encoding': 'chunked' };
			const request = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/hook/t1', headers }, (response) => resolve(response.resume().statusCode ?? 0));
			request.on('error', reject);
			request.end('x'.repeat(70_000));
		}).catch(() => 413);
		expect(status).toBe(413);
		expect(run).not.toHaveBeenCalled();
	});
	it('answers 429 after 10 requests in a minute', async () => {
		const port = await serveHooks(run);
		const statuses: number[] = [];
		for (let index = 0; index < 11; index++) statuses.push(await send(port, {}));
		expect(statuses.slice(0, 10).every((status) => status === 202)).toBe(true);
		expect(statuses[10]).toBe(429);
	});
	it('answers 500 when the run throws or rejects, without saying why', async () => {
		const port = await serveHooks(run);
		run.mockImplementationOnce(() => Promise.reject(new Error('secret path')) as never);
		const response = await fetch(`http://127.0.0.1:${port}/hook/t1`, {
			method: 'POST',
			headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
			body: '{}',
		});
		expect(response.status).toBe(500);
		expect(await response.text()).toBe('');
		expect(await send(port, {})).toBe(202);
	});
	it('takes a free port when another program holds the wanted one', async () => {
		const taken = http.createServer();
		const wanted = await new Promise<number>((resolve) =>
			taken.listen(0, '127.0.0.1', () => resolve((taken.address() as { port: number }).port))
		);
		try {
			const port = await serveHooks(run, wanted);
			expect(port).not.toBe(wanted);
			expect(listener.port).toBe(port);
			expect(await send(port, {})).toBe(202);
		} finally {
			taken.close();
		}
	});
	it('gives the terminal of a bot larger bodies and no limit a minute, and refuses its stream', async () => {
		hooks.set('terminal-1', hookDigest('secret'));
		const port = await serveHooks(run);
		const path = '/hook/terminal-1';
		expect(await send(port, { path, method: 'GET' })).toBe(405);
		for (let index = 0; index < 12; index++) expect(await send(port, { path, body: 'x'.repeat(70_000), type: 'text/plain' })).toBe(202);
		expect(await send(port, { path, auth: 'Bearer nope' })).toBe(401);
		expect(run).toHaveBeenCalledTimes(12);
	});
	it('counts no request with a wrong token towards the limit', async () => {
		const port = await serveHooks(run);
		for (let index = 0; index < 12; index++) expect(await send(port, { auth: 'Bearer nope' })).toBe(401);
		expect(await send(port, {})).toBe(202);
	});
	it('stops listening when the last hook is gone', async () => {
		hooks.set('t2', hookDigest('other'));
		const port = await serveHooks(run);
		unhook('t2');
		expect(await send(port, {})).toBe(202);
		unhook('t1');
		await expect(send(port, {})).rejects.toThrow();
		expect(listener.server).toBeUndefined();
	});
});
