import { findModel } from '../models';
import { getRuntime } from './tasks_get_runtime';
import type { TaskRuntime, TaskSchedule } from './tasks_types';

export function resolveRuntime({ model }: TaskSchedule): TaskRuntime | undefined {
	if (!model) return getRuntime();
	if (!findModel(model.providerId, 'llm', model.modelId))
		throw new Error(
			`The model "${model.modelId}" of "${model.providerId}" is no longer available. Choose another model for this task.`
		);
	return { ...model, options: {} };
}
