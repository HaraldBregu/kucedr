import cron from 'node-cron';
import type { Bot, BotTrigger } from '../../../shared/bot';

export function scheduleListener(_bot: Bot, trigger: BotTrigger, fire: () => void): (() => void) | undefined {
	if (trigger.kind !== 'schedule' || !cron.validate(trigger.cron)) return undefined;
	const job = cron.schedule(trigger.cron, () => fire());
	return () => void job.destroy();
}
