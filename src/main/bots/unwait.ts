import type { Bot } from '../../shared/bot';
import { mapTriggers } from '../../shared/triggers/map';

export function unwaitBot(bot: Bot, gone: (id: string) => boolean): Bot {
	if (!bot.tasks) return bot;
	return {
		...bot,
		tasks: bot.tasks.map((task) => mapTriggers(task, (trigger) => (trigger.kind === 'event' && trigger.bot && gone(trigger.bot) ? undefined : trigger))),
	};
}
