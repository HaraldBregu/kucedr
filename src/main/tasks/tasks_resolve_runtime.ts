import { normalizeProviderId } from '../../shared/provider_types';
import { CUSTOM_PROVIDER_ID } from '../../shared/providers/custom';
import { findModel, loadProviders } from '../models';
import { getResolvedProvider } from '../settings_store';
import { getRuntime } from './tasks_get_runtime';
import type { TaskRuntime, TaskSchedule } from './tasks_types';
import { phrase } from '../phrase';

export function resolveRuntime({ model }: TaskSchedule): TaskRuntime | undefined {
	if (!model) return getRuntime();
	const id = normalizeProviderId(model.providerId);
	// A provider with a live list, or the user's own, serves models no manifest names.
	const live = id === CUSTOM_PROVIDER_ID || loadProviders().some((provider) => provider.id === id && provider.modelsUrl);
	if (!findModel(id, 'llm', model.modelId) && !(live && getResolvedProvider(id)))
		throw new Error(
			phrase('taskModelGone', { modelId: model.modelId, providerId: model.providerId })
		);
	return { ...model, options: {} };
}
