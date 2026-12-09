import cron from 'node-cron';
import { tasks } from './tasks_module_state';
import { unwatch } from './tasks_unwatch';

export function unscheduleJob(scheduleId: string): void {
	unwatch(scheduleId);
	const task = tasks.get(scheduleId);
	if (task) {
		task.stop();
		tasks.delete(scheduleId);
	}
	for (const cronTask of cron.getTasks().values()) {
		if (cronTask.name === `tasks:${scheduleId}`) void cronTask.destroy();
	}
}
