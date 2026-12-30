import { enabled } from './tasks_module_state';
import { activate } from './tasks_activate';
import { fire } from './tasks_fire';
import { missed } from './tasks_missed';
import { isActiveSchedule } from './tasks_is_active_schedule';
import { list } from './tasks_list';
import { pruneProposals } from './tasks_prune';
import { reconcile } from './tasks_reconcile';

export async function startTask(): Promise<void> {
	void pruneProposals();
	if (!enabled) {
		console.warn('[Task]', 'Task automatic execution is globally disabled.');
		return;
	}
	reconcile();
	for (const schedule of list().filter(isActiveSchedule)) {
		activate(schedule);
		if (
			schedule.catchUp &&
			schedule.cronExpression &&
			missed(
				schedule.cronExpression,
				new Date(Math.max(Date.parse(schedule.since ?? schedule.updatedAt), Date.parse(schedule.lastRun?.at ?? schedule.createdAt)))
			)
		) {
			console.info('[Task]', `Schedule ${schedule.id} missed a run while the app was closed; running it once.`);
			fire(schedule.id);
		}
		if (schedule.trigger?.kind === 'start') fire(schedule.id, 'start');
	}
	console.info('[Task]', 'Task service started.');
}
