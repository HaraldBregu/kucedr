import type { TaskSchedule, TaskStart } from './tasks_types';

// What starts a task beside a time, a folder and a web request.
export function signals({ trigger, also = [] }: Pick<TaskSchedule, 'trigger' | 'also'>): TaskStart[] {
	return [...(trigger ? [trigger] : []), ...also.filter((item) => item.kind !== 'schedule' && item.kind !== 'files')];
}
