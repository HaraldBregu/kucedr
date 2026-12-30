import { spend } from './tasks_spend';
import type { TaskHold, TaskSchedule } from './tasks_types';

export function held(
	schedule: Pick<TaskSchedule, 'ceilings' | 'spend' | 'runs' | 'harness'>,
	now = new Date()
): TaskHold | undefined {
	const ceiling = schedule.ceilings?.monthMicros;
	if (ceiling === undefined || schedule.harness) return undefined;
	const { month, costMicros, unknownCalls } = spend(schedule, now);
	if (unknownCalls > 0) return 'unknown';
	const last = schedule.runs?.[0];
	if (last?.stopped === 'month' && last.at.startsWith(month)) return 'month';
	return costMicros >= ceiling ? 'month' : undefined;
}
