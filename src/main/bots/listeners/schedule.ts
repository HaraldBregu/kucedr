import cron from 'node-cron';
import type { Bot, BotTask, BotTrigger } from '../../../shared/bot';
import { missed } from '../../tasks/tasks_missed';

// A time that comes due while the computer sleeps or the app is busy for more than a second is reported as missed, not run;
// it runs once then, and the task's own guard drops the rest when several were missed.
// ponytail: a time that passed while the app was closed is counted from the task's last run, so a task that never ran is not caught up.
export function scheduleListener(bot: Bot, trigger: BotTrigger, fire: () => void, first: boolean, task: BotTask): (() => void) | undefined {
	if (trigger.kind !== 'schedule' || !cron.validate(trigger.cron)) return undefined;
	const last = first ? bot.runs?.find((run) => run.task === task.id)?.at : undefined;
	const owed = last !== undefined && missed(trigger.cron, new Date(last));
	const job = cron.schedule(trigger.cron, () => fire());
	job.on('execution:missed', () => fire());
	if (owed) {
		console.info('[Bot]', `${bot.name}: a scheduled time passed while the app was closed, so the task runs once now.`);
		setImmediate(fire);
	}
	return () => void job.destroy();
}
