import { spend } from './tasks_spend';
import type { TaskSchedule, TaskSpend, TaskUsage } from './tasks_types';

export function charge(
	schedule: Pick<TaskSchedule, 'spend'>,
	usage: TaskUsage | undefined,
	now = new Date()
): TaskSpend {
	const current = spend(schedule, now);
	return {
		month: current.month,
		tokens: current.tokens + (usage?.tokens ?? 0),
		costMicros: current.costMicros + (usage?.costMicros ?? 0),
		unknownCalls: current.unknownCalls + (usage ? usage.unknownCalls : 1),
		credits: (current.credits ?? 0) + (usage?.credits ?? 0),
	};
}
