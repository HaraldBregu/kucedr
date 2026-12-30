import type { TaskSchedule } from './tasks_types';

// Whether what starts the task is as it was, so that a run that already waits goes on.
export function sameStart(current: TaskSchedule, next: TaskSchedule): boolean {
	const [before, after] = [current, next].map(({ pending, cronExpression, catchUp, fileTrigger, folder, webhook, trigger }) =>
		JSON.stringify([pending === true, cronExpression, catchUp === true, fileTrigger && [fileTrigger, folder], webhook, trigger])
	);
	return before === after;
}
