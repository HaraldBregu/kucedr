import type { MemoryRoute } from '../../shared/memory_types';
import { getModelId, getProviderId } from './agent_store';

export function chatRoute(): MemoryRoute | undefined {
	const providerId = getProviderId();
	const modelId = getModelId();
	return providerId && modelId ? { providerId, modelId } : undefined;
}
