import type { MemoryRoute } from '../../shared/memory_types';
import { getModelId, getProviderId } from './agent_store';

export function chatRoute(chosen?: MemoryRoute): MemoryRoute | undefined {
	// A chat that started on a coding agent with no model set up has none of its own.
	if (chosen?.providerId && chosen.modelId) return chosen;
	const providerId = getProviderId();
	const modelId = getModelId();
	return providerId && modelId ? { providerId, modelId } : undefined;
}
