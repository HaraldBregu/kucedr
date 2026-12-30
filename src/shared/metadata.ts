import type { ModelMetadata, ProviderModel } from './model_types';
import type { PublicProvider } from './provider_types';

export function resolveModelMetadata(
	model: ProviderModel | undefined,
	provider: PublicProvider | undefined,
	modelId: string
): ModelMetadata | undefined {
	if (model?.metadata && !model.discovered)
		// A model that takes reasoning_effort but does not say how it is written is sent only a level it lists.
		return model.metadata.inputs?.reasoning_effort?.enum && !model.metadata.effort
			? { ...model.metadata, clampEffort: true, effort: { path: 'reasoning_effort', strict: true } }
			: model.metadata;
	const discovery = provider?.discoveryMetadata;
	const family = discovery?.families?.find((item) =>
		modelId.toLowerCase().includes(item.match.toLowerCase())
	);
	return discovery && family ? { ...discovery, ...family.metadata } : discovery;
}
