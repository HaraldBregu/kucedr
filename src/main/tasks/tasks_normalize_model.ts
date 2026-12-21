import type { TaskModel } from './tasks_types';

export function normalizeModel(model: TaskModel): TaskModel {
	const providerId = typeof model.providerId === 'string' ? model.providerId.trim() : '';
	const modelId = typeof model.modelId === 'string' ? model.modelId.trim() : '';
	if (!providerId || !modelId) throw new Error('Task model is invalid.');
	return { providerId, modelId };
}
