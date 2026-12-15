import cron from 'node-cron';
import type { Bot, BotTrigger } from '../../../shared/bot';

// A time that comes due while the computer sleeps or the app is busy for more than a second is reported as missed, not run;
// it runs once then, and the task's own guard drops the rest when several were missed.
export function scheduleListener(_bot: Bot, trigger: BotTrigger, fire: () => void): (() => void) | undefined {
	if (trigger.kind !== 'schedule' || !cron.validate(trigger.cron)) return undefined;
	const job = cron.schedule(trigger.cron, () => fire());
	job.on('execution:missed', () => fire());
	return () => void job.destroy();
}
