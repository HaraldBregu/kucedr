import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { botStore } from './store';

export function updateBot(id: string, input: BotInput): Bot {
	const bots = botStore().get('bots');
	const current = bots.find((bot) => bot.id === id);
	if (!current) throw new Error('Bot not found.');
	const bot: Bot = {
		...checkBot(input),
		id,
		...(current.status ? { status: current.status } : {}),
		...(current.runs ? { runs: current.runs } : {}),
		...(current.workspace ? { workspace: current.workspace } : {}),
		createdAt: current.createdAt,
	};
	botStore().set('bots', bots.map((item) => (item.id === id ? bot : item)));
	return bot;
}
