import { liveProviderModels, providerIdsFor, providerModels, providers } from '@/lib/providers';
import type { ProviderModel } from '@shared/model_types';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

export interface ModelGroup {
	id: string;
	discoveryLabel?: string;
	models: ProviderModel[];
}

// The chat models of every provider, live where the provider lists them, plus a configured custom provider.
export async function modelGroups(custom?: { id: string }): Promise<ModelGroup[]> {
	const ids = [...new Set([...providerIdsFor('llm'), ...providers().filter((provider) => provider.modelsUrl).map((provider) => provider.id)])];
	const groups: ModelGroup[] = await Promise.all(
		ids.map(async (id) => ({
			id,
			discoveryLabel: providers().find((provider) => provider.id === id)?.discoveryLabel,
			models: await liveProviderModels(id, providerModels(id, 'llm')),
		}))
	);
	if (custom) {
		const models = await window.provider.listCustomModels({ id: custom.id }).catch(() => []);
		groups.push({ id: CUSTOM_PROVIDER_ID, discoveryLabel: undefined, models: models.map((id) => ({ id, name: id })) });
	}
	return groups;
}
