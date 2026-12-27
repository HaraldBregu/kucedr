import cron from 'node-cron';
import { listeners, tasks, waiting } from './tasks_module_state';
import { unwatch } from './tasks_unwatch';

export function unscheduleJob(scheduleId: string): void {
	unwatch(scheduleId);
	waiting.delete(scheduleId);
	listeners.get(scheduleId)?.();
	listeners.delete(scheduleId);
	const task = tasks.get(scheduleId);
	if (task) {
		task.stop();
		tasks.delete(scheduleId);
	}
	for (const cronTask of cron.getTasks().values()) {
		if (cronTask.name === `tasks:${scheduleId}`) void cronTask.destroy();
	}
}
