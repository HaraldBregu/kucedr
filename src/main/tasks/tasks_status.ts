import { listSchedules } from './tasks_list_schedules';
import { running, tasks } from './tasks_module_state';
import type { TaskStatus } from './tasks_types';

export function listStatus(): TaskStatus[] {
	return listSchedules().map((schedule) => {
		const nextRun = tasks.get(schedule.id)?.getNextRun()?.toISOString();
		return { ...schedule, running: running.has(schedule.id), ...(nextRun ? { nextRun } : {}) };
	});
}
