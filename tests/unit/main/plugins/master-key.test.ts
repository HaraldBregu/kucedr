import { getResolvedProvider } from '../../../../src/main/settings_store';
import { getStoredSearchProviders } from '../../../../src/main/search/search_get_providers';

jest.mock('../../../../src/main/plugins/plugins_settings', () => ({
	pluginSettings: (id: string) =>
		id === 'openai' || id === 'tavily' ? { apiKey: `${id}-master` } : {},
}));
jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openai',
			manifest: {
				providerId: 'openai',
				providerName: 'OpenAI',
				models: [
					{
						id: 'gpt-5.4-mini',
						name: 'GPT-5.4 Mini',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
						metadata: { promptAttachments: [] },
					},
				],
			},
			plugin: { id: 'openai', name: 'openai' },
		},
		{
			directory: '/plugins/tavily',
			manifest: {
				providerId: 'tavily',
				providerName: 'Tavily',
				web_search: [
					{
						id: 'web-search',
						name: 'Web Search',
						url: 'https://api.tavily.com/search',
						authentication: 'api-key',
					},
				],
			},
			plugin: { id: 'tavily', name: 'tavily' },
		},
	],
}));
jest.mock('../../../../src/main/search/search_store', () => ({ getSearchProviders: () => [] }));

it('uses the plugin master API key for model and search requests', () => {
	expect(getResolvedProvider('openai')?.apiKey).toBe('openai-master');
	expect(getStoredSearchProviders()).toContainEqual(
		expect.objectContaining({ id: 'tavily', saved: true })
	);
});
