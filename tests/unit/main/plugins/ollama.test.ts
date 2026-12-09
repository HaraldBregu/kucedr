import { loadModels, loadProviders } from '../../../../src/main/models';
import { getResolvedProvider } from '../../../../src/main/settings_store';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/ollama',
			manifest: {
				providerId: 'ollama',
				providerName: 'Ollama',
				authentication: 'none',
				baseUrl: 'http://localhost:11434/v1',
				modelsUrl: 'http://localhost:11434/v1/models',
				models: [
					{
						id: 'auto',
						name: 'Ollama model discovery',
						type: 'large-language-model',
						authentication: 'none',
						discoveryOnly: true,
						url: 'http://localhost:11434/v1',
						location: 'local',
						metadata: { promptAttachments: [] },
					},
				],
			},
			plugin: { id: 'ollama', name: 'Ollama' },
		},
	],
}));

it('exposes Ollama discovery URLs without exposing the discovery entry as a model', () => {
	expect(loadProviders()).toContainEqual(
		expect.objectContaining({
			id: 'ollama',
			baseUrl: 'http://localhost:11434/v1',
			modelsUrl: 'http://localhost:11434/v1/models',
		})
	);
	expect(loadModels().filter((model) => model.provider.id === 'ollama')).toEqual([]);
	expect(getResolvedProvider('ollama')).toMatchObject({
		id: 'ollama',
		apiKey: '',
		baseURL: 'http://localhost:11434/v1',
		authentication: 'none',
	});
});
