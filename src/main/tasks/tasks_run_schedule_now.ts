import { fire } from './tasks_fire';
import { full } from './tasks_full';
import { getSchedule } from './tasks_get_schedule';
import { held } from './tasks_held';
import { MAX_RUNNING_TASKS } from './tasks_limits';
import { running } from './tasks_module_state';
import { trigger } from './tasks_trigger';
import type { TaskScheduledTask } from './tasks_types';
import { phrase } from '../phrase';

export function runScheduleNow(scheduleId: string): TaskScheduledTask {
	const schedule = getSchedule(scheduleId);
	if (schedule?.pending) throw new Error(phrase('taskPending'));
	if (schedule?.disabled) throw new Error(phrase('taskDisabled'));
	const hold = held(schedule);
	if (running.has(scheduleId)) throw new Error(phrase('taskRunning', { scheduleId }));
	if (full(schedule))
		throw new Error(phrase('tasksFull', { MAX_RUNNING_TASKS }));
	if (hold === 'month')
		throw new Error(
			phrase('taskMonthCeiling')
		);
	if (hold === 'unknown')
		throw new Error(
			phrase('taskMonthUnknown')
		);
	if (schedule?.queue && schedule.queue.items.length === 0)
		throw new Error(phrase('taskQueueEmpty'));
	if (fire(scheduleId, 'manual') === 'missing') throw new Error(phrase('taskMissing', { scheduleId }));
	return trigger(scheduleId);
}
