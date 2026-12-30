const mockConnect = jest.fn();
const mockClose = jest.fn(async (_client: unknown) => undefined);
jest.mock('../../../../../src/main/mcp', () => ({
	connect: (...args: unknown[]) => mockConnect(...args),
	close: (client: unknown) => mockClose(client),
}));

import { mcpPool } from '../../../../../src/main/agent/tools/mcp/pool';
import { privacyChanged } from '../../../../../src/main/privacy/state';
import type { McpData } from '../../../../../src/shared/mcp_types';

const IDLE_MS = 5 * 60_000;
const server = (url = 'https://mcp.test'): McpData => ({ type: 'http', url }) as McpData;
const settle = (): Promise<void> => jest.advanceTimersByTimeAsync(0).then(() => undefined);
let clients: { id: number; onclose?: () => void }[];

beforeEach(() => {
	jest.useFakeTimers();
	clients = [];
	mockConnect.mockImplementation(async () => {
		const client = { id: clients.length };
		clients.push(client);
		return client;
	});
});

afterEach(async () => {
	mcpPool.closeAll();
	await settle();
	jest.useRealTimers();
});

it('shares one connection between runs and closes it five idle minutes after the last one', async () => {
	const first = mcpPool.acquire('a', server());
	expect(mcpPool.acquire('a', server())).toBe(first);
	mcpPool.release(first);
	await jest.advanceTimersByTimeAsync(IDLE_MS * 2);
	expect(mockClose).not.toHaveBeenCalled();

	mcpPool.release(first);
	await jest.advanceTimersByTimeAsync(IDLE_MS - 1);
	expect(mcpPool.acquire('a', server())).toBe(first);
	mcpPool.release(first);
	await jest.advanceTimersByTimeAsync(IDLE_MS - 1);
	expect(mockClose).not.toHaveBeenCalled();
	await jest.advanceTimersByTimeAsync(1);
	expect(mockClose).toHaveBeenCalledTimes(1);
	expect(mockConnect).toHaveBeenCalledTimes(1);
});

it('connects again with changed settings and lets the run that holds the old connection finish', async () => {
	const old = mcpPool.acquire('a', server());
	const next = mcpPool.acquire('a', server('https://other.test'));
	expect(next).not.toBe(old);
	await settle();
	expect(mockClose).not.toHaveBeenCalled();
	mcpPool.release(old);
	await settle();
	expect(mockClose.mock.calls).toEqual([[clients[0]]]);
	expect(next.dropped).toBe(false);
});

it('closes at once when nobody uses a server whose plugin is gone', async () => {
	mcpPool.release(mcpPool.acquire('a', server()));
	mcpPool.forget('a');
	await settle();
	expect(mockClose).toHaveBeenCalledTimes(1);
});

it('forgets a connection that failed or that the server closed', async () => {
	mockConnect.mockRejectedValueOnce(new Error('offline'));
	const failed = mcpPool.acquire('a', server());
	await expect(failed.client).rejects.toThrow('offline');
	await settle();
	expect(failed.dropped).toBe(true);

	const live = mcpPool.acquire('a', server());
	await settle();
	clients[0]!.onclose!();
	expect(live.dropped).toBe(true);
	expect(mcpPool.acquire('a', server())).not.toBe(live);
});

it('closes every connection when the privacy route changes, also one in use', async () => {
	const used = mcpPool.acquire('a', server());
	mcpPool.release(mcpPool.acquire('b', server()));
	privacyChanged.emit('change');
	await settle();
	expect(used.dropped).toBe(true);
	expect(mockClose).toHaveBeenCalledTimes(2);
});
