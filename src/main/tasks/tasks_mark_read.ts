import { getSchedule } from './tasks_get_schedule';
import { update } from './tasks_update';
import type { TaskSchedule } from './tasks_types';

export function markRead(scheduleId: string, at?: string): TaskSchedule {
	const schedule = getSchedule(scheduleId);
	return update(schedule.id, {
		runs: (schedule.runs ?? []).map((run) =>
			at === undefined || run.at === at ? { ...run, read: true } : run
		),
	});
}
