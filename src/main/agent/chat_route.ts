import type { MemoryRoute } from '../../shared/memory_types';
import { getModelId, getProviderId } from './agent_store';

export function chatRoute(chosen?: MemoryRoute): MemoryRoute | undefined {
	if (chosen) return chosen;
	const providerId = getProviderId();
	const modelId = getModelId();
	return providerId && modelId ? { providerId, modelId } : undefined;
}
