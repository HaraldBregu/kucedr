import { createMcpFetch } from '../../../../src/main/mcp/mcp_fetch';

const refresh = (token: string): RequestInit => ({
	method: 'POST',
	body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token }),
});

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('never follows a redirect with the key of the server', async () => {
	const fetcher = jest.fn(async () => new Response('ok'));
	const send = createMcpFetch(fetcher as never);

	await send('https://mail.example/mcp', { redirect: 'follow', headers: { Authorization: 'Bearer secret' } });
	await send('https://mail.example/mcp');
	await send('https://mail.example/mcp', { redirect: 'manual' });

	expect(fetcher.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1].redirect)).toEqual(['error', 'error', 'manual']);
});

it('renews a sign-in once when several calls need it at the same time', async () => {
	let turn = 0;
	const fetcher = jest.fn(async () => Response.json({ access_token: `token-${++turn}` }));
	const [first, second] = [createMcpFetch(fetcher as never), createMcpFetch(fetcher as never)];

	const answers = await Promise.all([
		first('https://mail.example/token', refresh('one')),
		second('https://mail.example/token', refresh('one')),
	]);
	expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual([{ access_token: 'token-1' }, { access_token: 'token-1' }]);

	await second('https://mail.example/token', refresh('two'));
	await second('https://other.example/token', refresh('one'));
	expect(fetcher).toHaveBeenCalledTimes(3);

	jest.advanceTimersByTime(1000);
	await first('https://mail.example/token', refresh('one'));
	expect(fetcher).toHaveBeenCalledTimes(4);
});

it('tries again after a renewal that failed', async () => {
	const fetcher = jest
		.fn()
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValueOnce(Response.json({ access_token: 'token' }));
	const send = createMcpFetch(fetcher as never);

	await expect(send('https://mail.example/token', refresh('three'))).rejects.toThrow('offline');
	expect(await (await send('https://mail.example/token', refresh('three'))).json()).toEqual({ access_token: 'token' });
});
