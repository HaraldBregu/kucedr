import { held } from './tasks_held';
import { DISARM_AFTER_FAILURES } from './tasks_limits';
import { listSchedules } from './tasks_list_schedules';
import { running, tasks } from './tasks_module_state';
import { spend } from './tasks_spend';
import type { TaskStatus } from './tasks_types';

export function listStatus(): TaskStatus[] {
	return listSchedules().map((schedule) => {
		const nextRun = tasks.get(schedule.id)?.getNextRun()?.toISOString();
		const hold = held(schedule);
		return {
			...schedule,
			spend: spend(schedule),
			running: running.has(schedule.id),
			disarmed: !schedule.enabled && (schedule.failures ?? 0) >= DISARM_AFTER_FAILURES,
			...(nextRun ? { nextRun } : {}),
			...(hold ? { held: hold } : {}),
		};
	});
}
