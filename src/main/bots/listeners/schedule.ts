import cron from 'node-cron';
import type { Bot, BotTask, BotTrigger } from '../../../shared/bot';
import { missed } from '../../tasks/tasks_missed';

// A time that comes due while the computer sleeps or the app is busy for more than a second is reported as missed, not run;
// it runs once then, and the task's own guard drops the rest when several were missed.
// A time that passed while the app was closed counts from the task's last run or from when its schedule was set, whichever is later.
export function scheduleListener(bot: Bot, trigger: BotTrigger, fire: () => void, first: boolean, task: BotTask): (() => void) | undefined {
	if (trigger.kind !== 'schedule' || !cron.validate(trigger.cron)) return undefined;
	const from = [bot.runs?.find((run) => run.task === task.id)?.at, trigger.since].flatMap((at) => (at ? [Date.parse(at)] : []));
	// A copied bot has the schedule of the one it was made from.
	const owed = first && from.length > 0 && missed(trigger.cron, new Date(Math.max(Date.parse(bot.createdAt), ...from)));
	const job = cron.schedule(trigger.cron, () => fire(), { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
	job.on('execution:missed', () => fire());
	if (owed) {
		console.info('[Bot]', `${bot.name}: a scheduled time passed while the app was closed, so the task runs once now.`);
		setImmediate(fire);
	}
	return () => void job.destroy();
}
