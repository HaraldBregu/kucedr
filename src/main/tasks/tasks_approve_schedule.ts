import { activate } from './tasks_activate';
import { getSchedule } from './tasks_get_schedule';
import { update } from './tasks_update';
import type { TaskSchedule } from './tasks_types';
import { phrase } from '../phrase';

// seen: the updatedAt of the version the user looked at; what changed since is not approved with it.
export function approveSchedule(scheduleId: string, seen: string): TaskSchedule {
	if (getSchedule(scheduleId).updatedAt !== seen) throw new Error(phrase('taskChanged'));
	return activate(update(scheduleId, { pending: undefined, updatedAt: new Date().toISOString() }));
}
