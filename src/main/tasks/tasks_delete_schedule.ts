import { dropPages } from '../bots/drop_pages';
import { getSchedule } from './tasks_get_schedule';
import { waiting } from './tasks_module_state';
import { pageDir } from './tasks_page_dir';
import { remove } from './tasks_remove';
import { removeProposals } from './tasks_proposal_remove';
import { stopRun } from './tasks_stop_run';
import { unscheduleJob } from './tasks_unschedule_job';

export function deleteSchedule(scheduleId: string): void {
	getSchedule(scheduleId);
	unscheduleJob(scheduleId);
	waiting.delete(scheduleId);
	stopRun(scheduleId);
	remove(scheduleId);
	dropPages(pageDir(), scheduleId);
	void removeProposals(scheduleId).catch((error) =>
		console.warn('[Task]', `The proposals of schedule ${scheduleId} could not be deleted.`, error)
	);
}
