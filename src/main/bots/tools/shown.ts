import type { BotTask } from '../../../shared/bot';
import { listBots } from '../list';

// A bot's background tasks as the bot tools give them to a model, in the fields the tools take back:
// a bot to wait for is named, not given by id, and the secret of a web request stays out.
export function shownTasks(tasks: readonly BotTask[] = []): Omit<BotTask, 'hook'>[] {
	const bots = listBots();
	return tasks.map(({ id, text, trigger, harness, model, effort }) => ({
		id,
		text,
		...(harness ? { harness } : {}),
		...(model ? { model, ...(effort ? { effort } : {}) } : {}),
		...(trigger?.kind === 'schedule'
			? { trigger: { kind: trigger.kind, cron: trigger.cron } }
			: trigger
				? { trigger: trigger.kind === 'event' && trigger.bot ? { ...trigger, bot: bots.find((bot) => bot.id === trigger.bot)?.name ?? trigger.bot } : trigger }
				: {}),
	}));
}
