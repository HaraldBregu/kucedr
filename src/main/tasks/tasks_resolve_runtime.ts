import { findModel } from '../models';
import { getRuntime } from './tasks_get_runtime';
import type { TaskRuntime, TaskSchedule } from './tasks_types';
import { phrase } from '../phrase';

export function resolveRuntime({ model }: TaskSchedule): TaskRuntime | undefined {
	if (!model) return getRuntime();
	if (!findModel(model.providerId, 'llm', model.modelId))
		throw new Error(
			phrase('taskModelGone', { modelId: model.modelId, providerId: model.providerId })
		);
	return { ...model, options: {} };
}
