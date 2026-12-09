import { spend } from './tasks_spend';
import type { TaskHold, TaskSchedule } from './tasks_types';

export function held(
	schedule: Pick<TaskSchedule, 'ceilings' | 'spend'>,
	now = new Date()
): TaskHold | undefined {
	const ceiling = schedule.ceilings?.monthMicros;
	if (ceiling === undefined) return undefined;
	const { costMicros, unknownCalls } = spend(schedule, now);
	if (unknownCalls > 0) return 'unknown';
	return costMicros >= ceiling ? 'month' : undefined;
}
