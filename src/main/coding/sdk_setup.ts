import { modelsFor } from '../models';
import { getProvider, listProviders } from '../settings_store';
import type { SdkSetup } from './harness/types';
import type { CodingAgent } from './harnesses';
import { phrase } from '../phrase';

// Connects an agent plugin to the providers and keys saved in Settings > Providers.
export function sdkSetup(agent: CodingAgent): SdkSetup {
	const { entry } = agent;
	if (agent.setup === 'key') return { entry, setup: 'key' };
	if (!agent.setup) return { entry };
	const allowed = (id: string): boolean => !agent.providers || agent.providers.includes(id);
	return {
		entry,
		setup: 'model',
		model(settings) {
			if (!settings.modelId || !allowed(settings.providerId)) return undefined;
			const provider = getProvider(settings.providerId);
			if (!provider?.apiKey)
				throw new Error(phrase('harnessProviderKey', { providerId: settings.providerId }));
			return {
				provider: settings.providerId,
				id: settings.modelId,
				apiKey: provider.apiKey,
				...(provider.baseUrl ? { baseUrl: provider.baseUrl } : {}),
			};
		},
		catalog() {
			const models = modelsFor('llm');
			return {
				providers: listProviders('models')
					.filter((provider) => provider.apiKey && allowed(provider.id))
					.map((provider) => ({
						id: provider.id,
						name: provider.name,
						authentication: 'api-key' as const,
						configured: true,
						models: models
							.filter((model) => model.provider.id === provider.id)
							.map((model) => ({ id: model.id, name: model.name, reasoning: false, contextWindow: 0 })),
					}))
					.filter((provider) => provider.models.length > 0),
			};
		},
	};
}
