import { activate } from './tasks_activate';
import { getSchedule } from './tasks_get_schedule';
import { unscheduleJob } from './tasks_unschedule_job';
import { update } from './tasks_update';

export function removeHook(scheduleId: string): void {
	getSchedule(scheduleId);
	unscheduleJob(scheduleId);
	activate(update(scheduleId, { webhook: undefined, updatedAt: new Date().toISOString() }));
}
