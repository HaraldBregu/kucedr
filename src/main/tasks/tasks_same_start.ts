import { watchers } from './tasks_module_state';
import type { TaskSchedule } from './tasks_types';

// Whether what starts the task is as it was, so that what already waits to start it goes on. A folder that is no longer watched is
// not: the next change of the task watches it again.
export function sameStart(current: TaskSchedule, next: TaskSchedule): boolean {
	const [before, after] = [current, next].map(({ pending, cronExpression, catchUp, fileTrigger, folder, webhook, trigger }) =>
		JSON.stringify([pending === true, cronExpression, catchUp === true, fileTrigger && [fileTrigger, folder], webhook, trigger])
	);
	return before === after && (!next.fileTrigger || watchers.has(next.id));
}
