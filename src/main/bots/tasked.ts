import type { Bot, BotTask } from '../../shared/bot';

// A bot as one of its background tasks runs it: on the model or coding agent the task picked in place of the bot's, with the
// bot's effort or agent settings where the task picked the bot's own and left them out; permissions and terminal stay the bot's.
export function taskedBot(bot: Bot, task?: BotTask): Bot {
	if (task?.model && !bot.harness) {
		const { effort, ...rest } = bot;
		const same = task.model.providerId === bot.model?.providerId && task.model.modelId === bot.model.modelId;
		const own = task.effort ?? (same ? effort : undefined);
		return { ...rest, model: task.model, ...(own ? { effort: own } : {}) };
	}
	if (task?.harness && bot.harness)
		return {
			...bot,
			harness: { ...(task.harness.id === bot.harness.id ? bot.harness : { toolMode: bot.harness.toolMode, terminal: bot.harness.terminal }), ...task.harness },
		};
	return bot;
}
