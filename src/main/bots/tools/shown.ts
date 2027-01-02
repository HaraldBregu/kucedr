import type { BotTask } from '../../../shared/bot';
import { mapTriggers } from '../../../shared/triggers/map';
import { listBots } from '../list';

// A bot's background tasks as the bot tools give them to a model, in the fields the tools take back:
// a bot to wait for is named, not given by id, and the secret of a web request stays out.
export function shownTasks(tasks: readonly BotTask[] = []): Omit<BotTask, 'hook'>[] {
	const bots = listBots();
	return tasks.map(({ id, text, trigger, also, harness, model, effort, disabled }) => ({
		id,
		text,
		...(disabled ? { disabled } : {}),
		...(harness ? { harness } : {}),
		...(model ? { model, ...(effort ? { effort } : {}) } : {}),
		...mapTriggers({ ...(trigger ? { trigger } : {}), ...(also ? { also } : {}) }, (item) =>
			item.kind === 'schedule'
				? { kind: item.kind, cron: item.cron }
				: item.kind === 'event' && item.bot
					? { ...item, bot: bots.find((bot) => bot.id === item.bot)?.name ?? item.bot }
					: item
		),
	}));
}
