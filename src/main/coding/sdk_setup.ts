import { modelsFor } from '../models';
import { getProvider, listProviders } from '../settings_store';
import type { SdkSetup } from './harness/types';
import type { SDK_AGENTS } from './sdk_agents';

// Connects an SDK agent to the providers and keys saved in Settings > Providers.
export function sdkSetup(agent: (typeof SDK_AGENTS)[number]): SdkSetup {
	if (agent.setup === 'key') return { id: agent.id, setup: 'key' };
	const allowed = (id: string): boolean => !agent.providers || agent.providers.includes(id);
	return {
		id: agent.id,
		setup: 'model',
		model(settings) {
			if (!settings.modelId || !allowed(settings.providerId)) return undefined;
			const provider = getProvider(settings.providerId);
			if (!provider?.apiKey)
				throw new Error(`Add an API key for ${settings.providerId} in Settings > Providers.`);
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
