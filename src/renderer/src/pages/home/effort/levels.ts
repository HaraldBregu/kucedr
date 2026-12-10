import type { ModelReasoningEffort } from '@shared/agent_types';
import { modelEfforts } from '@shared/effort';
import { resolveModelMetadata } from '@shared/metadata';
import { resolveModelEffort } from '@shared/resolve_effort';
import type { ProviderModel } from '@shared/model_types';
import { providers } from '@/lib/providers';
import { DEFAULT_EFFORT } from './default';

// The efforts a model offers and the one it runs at when none is picked.
export function effortLevels(
	groups: readonly { id: string; models: readonly ProviderModel[] }[],
	providerId: string,
	modelId: string
): { levels: ModelReasoningEffort[]; fallback?: ModelReasoningEffort } {
	const selected = groups.find((group) => group.id === providerId)?.models.find((model) => model.id === modelId);
	const metadata = resolveModelMetadata(selected, providers().find((provider) => provider.id === providerId), modelId);
	return {
		levels: modelEfforts(selected?.metadata),
		fallback:
			!metadata?.effort || metadata.effort.strict
				? undefined
				: metadata.clampEffort
					? resolveModelEffort(DEFAULT_EFFORT, modelEfforts(metadata))
					: DEFAULT_EFFORT,
	};
}
