import type { SpecialistModel } from '../../shared/specialists';
import { providerModels } from '../models';
import { getResolvedProvider } from '../settings_store';

export function modelInstalled({ providerId, modelId }: SpecialistModel): boolean {
	if (!getResolvedProvider(providerId)) return false;
	const listed = providerModels(providerId, 'llm');
	return listed.length === 0 || listed.some((model) => model.id === modelId);
}
