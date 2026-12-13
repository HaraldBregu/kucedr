import cron from 'node-cron';
import type { Bot } from '../../../shared/bot';

export function scheduleListener(bot: Bot, fire: () => void): (() => void) | undefined {
	if (!bot.schedule || !cron.validate(bot.schedule)) return undefined;
	const job = cron.schedule(bot.schedule, () => fire(), { name: `bots:${bot.id}` });
	return () => void job.destroy();
}
