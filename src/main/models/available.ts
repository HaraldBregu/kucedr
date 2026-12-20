import type { ModelCapability } from '../../shared/model_types';
import { loadModels } from '../models';
import { getProvider } from '../settings_store';

/** First model of a capability whose provider is set up, the catalog `default` one first. */
export function availableModel(
	type: ModelCapability,
	providerId?: string
): { providerId: string; modelId: string } | undefined {
	const models = loadModels().filter(
		(model) =>
			model.type === type &&
			(!providerId || model.provider.id === providerId) &&
			((model.authentication ?? model.provider.authentication) === 'none' ||
				Boolean(getProvider(model.provider.id)?.apiKey.trim()))
	);
	const model = models.find((candidate) => candidate.default) ?? models[0];
	return model && { providerId: model.provider.id, modelId: model.id };
}
