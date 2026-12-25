import { resolveContextWindow } from '../../../../src/main/models/context';
import * as catalog from '../../../../src/main/models';

afterEach(() => jest.restoreAllMocks());

describe('catalog context resolution', () => {
	it('uses the configured catalog context limit without contacting the provider', async () => {
		const find = jest.spyOn(catalog, 'findModel').mockReturnValue({
			metadata: { contextWindow: 8192 },
		} as never);
		const fetcher = jest.spyOn(globalThis, 'fetch');
		await expect(
			resolveContextWindow({ id: 'openai', apiKey: 'key' }, 'catalog-model')
		).resolves.toBe(8192);
		expect(find).toHaveBeenCalledWith('openai', 'llm', 'catalog-model');
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('keeps an unknown custom context limit unavailable without contacting the provider', async () => {
		jest.spyOn(catalog, 'findModel').mockReturnValue(undefined);
		const fetcher = jest.spyOn(globalThis, 'fetch');
		await expect(
			resolveContextWindow(
				{ id: 'custom', apiKey: 'key', baseURL: 'https://models.example/v1' },
				'custom-model'
			)
		).resolves.toBeUndefined();
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('reads the limit of a live-list model from the provider once per provider', async () => {
		jest.spyOn(catalog, 'findModel').mockReturnValue(undefined);
		jest
			.spyOn(catalog, 'loadProviders')
			.mockReturnValue([{ id: 'live', modelsUrl: 'https://models.example/v1/models' }] as never);
		const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
			ok: true,
			json: async () => ({ data: [{ id: 'big', context_length: 1_000_000 }, { id: 'plain' }] }),
		} as never);
		await expect(resolveContextWindow({ id: 'live', apiKey: 'key' }, 'big')).resolves.toBe(
			1_000_000
		);
		await expect(
			resolveContextWindow({ id: 'live', apiKey: 'key' }, 'plain')
		).resolves.toBeUndefined();
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it('leaves the context limit unavailable when no provider is selected', async () => {
		const find = jest.spyOn(catalog, 'findModel');
		await expect(resolveContextWindow(undefined, 'model')).resolves.toBeUndefined();
		expect(find).not.toHaveBeenCalled();
	});
});
