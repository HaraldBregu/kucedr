import { fire } from './tasks_fire';
import { getSchedule } from './tasks_get_schedule';
import { held } from './tasks_held';
import { MAX_RUNNING_TASKS } from './tasks_limits';
import { running } from './tasks_module_state';
import type { TaskScheduledTask } from './tasks_types';

export function runScheduleNow(scheduleId: string): TaskScheduledTask {
	const schedule = getSchedule(scheduleId);
	const hold = held(schedule);
	if (running.has(scheduleId)) throw new Error(`Task schedule is already running: ${scheduleId}`);
	if (running.size >= MAX_RUNNING_TASKS)
		throw new Error(`${MAX_RUNNING_TASKS} tasks are already running. Try again when one finishes.`);
	if (hold === 'month')
		throw new Error(
			'This task reached its monthly cost ceiling. It runs again next month, or after the ceiling is raised.'
		);
	if (hold === 'unknown')
		throw new Error(
			'A model call of this task reported no cost this month, so its monthly cost ceiling cannot be checked. It runs again next month, or after the ceiling is removed.'
		);
	if (schedule?.queue && schedule.queue.items.length === 0)
		throw new Error('The queue of this task is empty, so there is nothing to run.');
	const task = fire(scheduleId, 'manual');
	if (!task) throw new Error(`Task schedule not found: ${scheduleId}`);
	return task;
}
