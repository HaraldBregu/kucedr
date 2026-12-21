import type { TaskSchedule, TaskSpend } from './tasks_types';

export function spend(schedule: Pick<TaskSchedule, 'spend'>, now = new Date()): TaskSpend {
	const month = now.toISOString().slice(0, 7);
	return schedule.spend?.month === month
		? schedule.spend
		: { month, tokens: 0, costMicros: 0, unknownCalls: 0 };
}
