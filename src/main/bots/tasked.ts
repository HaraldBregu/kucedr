import type { Bot, BotTask } from '../../shared/bot';

// A bot as one of its background tasks runs it: on the model the task picked in place of the bot's, with the bot's effort where
// the task picked the bot's own model and left its effort out. A task on a coding agent keeps that in its chat, like any chat.
export function taskedBot(bot: Bot, task?: BotTask): Bot {
	if (!task?.model) return bot;
	const { effort, ...rest } = bot;
	const same = task.model.providerId === bot.model?.providerId && task.model.modelId === bot.model.modelId;
	const own = task.effort ?? (same ? effort : undefined);
	return { ...rest, model: task.model, ...(own ? { effort: own } : {}) };
}
