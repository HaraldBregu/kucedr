import type { Bot } from '../../shared/bot';

export function unwaitBot(bot: Bot, gone: (id: string) => boolean): Bot {
	if (!bot.tasks) return bot;
	return {
		...bot,
		tasks: bot.tasks.map((task) => {
			if (task.trigger?.kind !== 'event' || !task.trigger.bot || !gone(task.trigger.bot)) return task;
			const { trigger: _trigger, ...rest } = task;
			return rest;
		}),
	};
}
