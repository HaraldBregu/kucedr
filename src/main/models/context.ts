import { discoveryModel, findModel } from '../models';
import { modelContextWindow } from '../../shared/model_context';
import type { ResolvedProvider } from '../../shared/provider_types';
import { liveModelLimits } from './live';
import { loadedContextWindow } from './loaded';

export async function resolveContextWindow(
	provider: ResolvedProvider | undefined,
	modelId: string
): Promise<number | undefined> {
	if (!provider) return undefined;
	const known = modelContextWindow(findModel(provider.id, 'llm', modelId)?.metadata);
	if (known) return known;
	const live = (await liveModelLimits(provider.id, modelId))?.contextWindow;
	if (live) return live;
	const paths = discoveryModel(provider.id, 'llm')?.metadata?.loadedContext;
	return paths ? loadedContextWindow(provider.baseURL, paths, modelId) : undefined;
}
