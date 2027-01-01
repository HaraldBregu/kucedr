import type { TaskSchedule } from './tasks_types';

// Whether what starts the task is as it was, so that a run that already waits goes on.
export function sameStart(current: TaskSchedule, next: TaskSchedule): boolean {
	const [before, after] = [current, next].map(({ pending, disabled, cronExpression, catchUp, fileTrigger, folder, webhook, trigger, also }) =>
		JSON.stringify([pending === true, disabled === true, cronExpression, catchUp === true, (fileTrigger || also?.some((item) => item.kind === 'files')) && [fileTrigger, folder], webhook, trigger, also])
	);
	return before === after;
}
