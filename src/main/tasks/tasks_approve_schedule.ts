import { activate } from './tasks_activate';
import { getSchedule } from './tasks_get_schedule';
import { update } from './tasks_update';
import type { TaskSchedule } from './tasks_types';

export function approveSchedule(scheduleId: string): TaskSchedule {
	getSchedule(scheduleId);
	return activate(update(scheduleId, { pending: undefined, updatedAt: new Date().toISOString() }));
}
