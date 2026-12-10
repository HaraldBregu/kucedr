import { spend } from './tasks_spend';
import type { TaskSchedule } from './tasks_types';

export function allowance(
	schedule: Pick<TaskSchedule, 'ceilings' | 'spend'>,
	now = new Date()
): number | undefined {
	const ceiling = schedule.ceilings?.monthMicros;
	return ceiling === undefined ? undefined : ceiling - spend(schedule, now).costMicros;
}
