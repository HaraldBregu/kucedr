import type { TaskFileTrigger, TaskSchedule } from './tasks_types';

// Every folder whose changes start a task.
export function watched({ fileTrigger, also = [] }: Pick<TaskSchedule, 'fileTrigger' | 'also'>): TaskFileTrigger[] {
	return [...(fileTrigger ? [fileTrigger] : []), ...also.flatMap((trigger) => (trigger.kind === 'files' ? [{ folder: trigger.folder }] : []))];
}
