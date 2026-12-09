import { loadModels, loadProviders } from '../../../../src/main/models';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openrouter',
			manifest: {
				providerId: 'openrouter',
				providerName: 'OpenRouter',
				modelsUrl: 'https://openrouter.ai/api/v1/models',
				models: [
					{
						id: 'openrouter/auto',
						name: 'Auto Router',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://openrouter.ai/api/v1',
						location: 'remote',
						metadata: { promptAttachments: [] },
					},
					{
						id: 'remote',
						name: 'Remote',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://openrouter.ai/api/v1',
						location: 'remote',
						discoveryOnly: true,
						metadata: { promptAttachments: [], discoveryInputs: { reasoning: { type: 'object' } } },
					},
				],
			},
			plugin: { id: 'openrouter', name: 'OpenRouter' },
		},
	],
}));

it('exposes remote discovery and its options without listing the discovery entry as a model', () => {
	expect(loadProviders()).toContainEqual(
		expect.objectContaining({
			id: 'openrouter',
			modelsUrl: 'https://openrouter.ai/api/v1/models',
			discoveryInputs: expect.objectContaining({ reasoning: expect.any(Object) }),
		})
	);
	expect(
		loadModels()
			.filter((model) => model.provider.id === 'openrouter')
			.map((model) => model.id)
	).toEqual(['openrouter/auto']);
});
