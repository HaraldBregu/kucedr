const mockProviders = [
	{ id: 'gateway', modelsUrl: 'https://gateway.test/models' },
	{ id: 'broken', modelsUrl: 'https://broken.test/models' },
	{ id: 'plain' },
];
jest.mock('../../../../src/main/models', () => ({ loadProviders: () => mockProviders }));

import { liveModelLimits } from '../../../../src/main/models/live';
import { loadedContextWindow } from '../../../../src/main/models/loaded';

const json = (value: unknown, status = 200): Response => new Response(JSON.stringify(value), { status });
let ask: jest.SpyInstance;

beforeEach(() => {
	jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
	ask = jest.spyOn(globalThis, 'fetch');
});
afterEach(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
});

describe('the limits a provider lists', () => {
	it('asks once for all models of a provider', async () => {
		ask.mockImplementation(async () =>
			json({ data: [{ id: 'a', context_length: 1000, max_output_tokens: 50 }, { id: 'b', context_window: 2000, max_output_tokens: 0 }, { id: 3 }, null] })
		);
		const [a, b] = await Promise.all([liveModelLimits('gateway', 'a'), liveModelLimits('gateway', 'b')]);

		expect(a).toEqual({ contextWindow: 1000, maxOutputTokens: 50 });
		expect(b).toEqual({ contextWindow: 2000, maxOutputTokens: undefined });
		await expect(liveModelLimits('gateway', 'gone')).resolves.toBeUndefined();
		await expect(liveModelLimits('plain', 'a')).resolves.toBeUndefined();
		expect(ask).toHaveBeenCalledTimes(1);
	});

	it('asks again a minute after a failure, not before', async () => {
		ask.mockImplementation(async () => json({}, 503));
		await expect(liveModelLimits('broken', 'a')).resolves.toBeUndefined();
		ask.mockImplementation(async () => json({ data: [{ id: 'a', context_length: 1000 }] }));
		await expect(liveModelLimits('broken', 'a')).resolves.toBeUndefined();
		expect(ask).toHaveBeenCalledTimes(1);

		await jest.advanceTimersByTimeAsync(60_000);
		await expect(liveModelLimits('broken', 'a')).resolves.toEqual({ contextWindow: 1000, maxOutputTokens: undefined });
	});
});

describe('the context a local model runs with', () => {
	const paths = { runningPath: '/api/ps', parametersPath: '/api/show' } as never;
	const read = (model = 'gemma', at = paths) => loadedContextWindow('http://127.0.0.1:11434/v1', at, model);

	it('takes the size of the loaded model, also when only its latest version is named', async () => {
		ask.mockImplementation(async () => json({ models: [{ name: 'other', context_length: 1 }, { name: 'gemma:latest', context_length: 8192 }] }));
		await expect(read()).resolves.toBe(8192);
		expect(String(ask.mock.calls[0][0])).toBe('http://127.0.0.1:11434/api/ps');
		expect(ask).toHaveBeenCalledTimes(1);
	});

	it('takes the size from the settings of a model that is not loaded', async () => {
		ask.mockImplementationOnce(async () => json({ models: [] })).mockImplementationOnce(async () => json({ parameters: 'stop "num_ctx 5"\nnum_ctx                        32768' }));
		await expect(read()).resolves.toBe(32768);
		expect(JSON.parse(String(ask.mock.calls[1][1].body))).toEqual({ model: 'gemma' });
	});

	it('knows nothing when the program does not answer, says nothing or is elsewhere', async () => {
		ask.mockRejectedValueOnce(new Error('refused'));
		await expect(read()).resolves.toBeUndefined();
		ask.mockImplementation(async () => json({}));
		await expect(read()).resolves.toBeUndefined();
		ask.mockClear();
		await expect(read('gemma', { runningPath: 'https://evil.test/ps', parametersPath: '/api/show' } as never)).resolves.toBeUndefined();
		expect(ask).not.toHaveBeenCalled();
	});
});
