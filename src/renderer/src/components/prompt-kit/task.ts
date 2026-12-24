export const TASK_TOOL_LABELS: Record<string, { readonly running: string; readonly done: string }> =
	{
		'task:create': { running: 'toolActivity.task.scheduling', done: 'toolActivity.task.scheduled' },
		'task:update': { running: 'toolActivity.task.updating', done: 'toolActivity.task.updated' },
		'task:delete': { running: 'toolActivity.task.deleting', done: 'toolActivity.task.deleted' },
		'task:list': { running: 'toolActivity.task.loadingAll', done: 'toolActivity.task.loadedAll' },
		'task:run': { running: 'toolActivity.task.running', done: 'toolActivity.task.started' },
		create_schedule: { running: 'toolActivity.task.scheduling', done: 'toolActivity.task.scheduled' },
		update_schedule: { running: 'toolActivity.task.updating', done: 'toolActivity.task.updated' },
		delete_schedule: { running: 'toolActivity.task.deleting', done: 'toolActivity.task.deleted' },
		get_schedule: { running: 'toolActivity.task.loading', done: 'toolActivity.task.loaded' },
		list_schedules: { running: 'toolActivity.task.loadingAll', done: 'toolActivity.task.loadedAll' },
		pause_schedule: { running: 'toolActivity.task.pausing', done: 'toolActivity.task.paused' },
		resume_schedule: { running: 'toolActivity.task.resuming', done: 'toolActivity.task.resumed' },
		run_schedule_now: { running: 'toolActivity.task.running', done: 'toolActivity.task.started' },
	};

export function isTaskToolType(type: string): boolean {
	return type.toLowerCase() in TASK_TOOL_LABELS;
}
