const mockDelay = jest.fn();
jest.mock('node:timers/promises', () => ({ setTimeout: (...args: unknown[]) => mockDelay(...args) }));

import { check } from '../../../../src/main/models/adapters/check';

const URL = 'https://maker.example/jobs/1';
const fetcher = jest.spyOn(globalThis, 'fetch');

beforeEach(() => {
	fetcher.mockReset();
	mockDelay.mockReset().mockResolvedValue(undefined);
});
afterAll(() => fetcher.mockRestore());

it('asks every five seconds for five minutes while the provider fails, then hands on its last answer', async () => {
	fetcher.mockImplementation(async () => new Response('busy', { status: 503 }));

	const answer = await check(URL, { headers: { Authorization: 'Bearer key' } });

	expect(answer.status).toBe(503);
	expect(await answer.text()).toBe('busy');
	expect(fetcher).toHaveBeenCalledTimes(61);
	expect(mockDelay.mock.calls.reduce((sum, [ms]) => sum + ms, 0)).toBe(5 * 60_000);
});

it('gives up on a connection that stays broken with what it said', async () => {
	fetcher.mockRejectedValue(new TypeError('fetch failed'));

	await expect(check(URL, {})).rejects.toThrow('fetch failed');
	expect(fetcher).toHaveBeenCalledTimes(61);
});

it.each([200, 400, 401, 404])('hands on an answer with the status %s at once', async (status) => {
	fetcher.mockImplementation(async () => new Response('answer', { status }));

	expect((await check(URL, {})).status).toBe(status);
	expect(fetcher).toHaveBeenCalledTimes(1);
});

it('fails at once on any other error', async () => {
	fetcher.mockRejectedValue(new TypeError('Invalid URL'));

	await expect(check(URL, {})).rejects.toThrow('Invalid URL');
	expect(fetcher).toHaveBeenCalledTimes(1);
});

it('stops with the user while it waits', async () => {
	const stop = new AbortController();
	fetcher.mockImplementation(async () => new Response('busy', { status: 429 }));
	mockDelay.mockImplementation(async (_ms: number, _value: unknown, { signal }: { signal?: AbortSignal }) => {
		stop.abort(new Error('stopped'));
		signal?.throwIfAborted();
	});

	await expect(check(URL, { signal: stop.signal })).rejects.toThrow('stopped');
	expect(fetcher).toHaveBeenCalledTimes(1);
});
