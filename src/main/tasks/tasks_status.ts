import { held } from './tasks_held';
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
			...(nextRun ? { nextRun } : {}),
			...(hold ? { held: hold } : {}),
		};
	});
}
