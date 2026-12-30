const mockSearch = jest.fn(async (_request: object, _signal?: AbortSignal) => ({ query: 'news', results: [] }));
const mockSettings = jest.fn();

jest.mock('../../../../../src/main/search', () => ({ getSearchSettings: () => mockSettings(), searchWeb: mockSearch }));
jest.mock('../../../../../src/main/models', () => ({
	loadWebSearches: () => [
		{ id: 'web', name: 'Web', provider: { id: 'one', name: 'One' } },
		{ id: 'web', name: 'Web', provider: { id: 'two', name: 'Two' } },
	],
}));
jest.mock('../../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['stored-key-0123456789'] }));

import { getSearchWebTools } from '../../../../../src/main/agent/tools/web/search_web';

beforeEach(() => mockSettings.mockReturnValue({ engineId: 'one/web', configured: { 'one/web': true, 'two/web': true } }));

it('sends no search that carries a stored key', async () => {
	const [tool] = getSearchWebTools();
	await expect(tool.run({ query: 'what is stored-key-0123456789' })).rejects.toThrow('Blocked: the search contains a stored key or token.');
	await expect(tool.run({ query: `what is ${encodeURIComponent('stored-key-0123456789')}` })).rejects.toThrow('Blocked');
	expect(mockSearch).not.toHaveBeenCalled();
	await tool.run({ query: 'news', engine: 'two/web' });
	expect(mockSearch).toHaveBeenCalledWith({ query: 'news', count: undefined, engine: 'two/web' }, undefined);
});

it('takes only an engine that is set up', async () => {
	const [tool] = getSearchWebTools();
	await expect(tool.run({ query: 'news', engine: 'three/web' })).rejects.toThrow();
	mockSettings.mockReturnValue({ engineId: 'one/web', configured: { 'two/web': true } });
	expect(getSearchWebTools()).toEqual([]);
	expect(mockSearch).not.toHaveBeenCalled();
});
