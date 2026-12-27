import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { botStore } from './store';
import { nameTaken } from './taken';
import { untask } from './untask';
import { phrase } from '../phrase';

export function updateBot(id: string, input: BotInput): Bot {
	const bots = botStore().get('bots');
	const current = bots.find((bot) => bot.id === id);
	if (!current) throw new Error(phrase('botNotFound'));
	const bot: Bot = {
		...checkBot(input),
		id,
		...(current.status ? { status: current.status } : {}),
		...(current.paused ? { paused: current.paused } : {}),
		...(current.runs ? { runs: current.runs } : {}),
		...(current.workspace ? { workspace: current.workspace } : {}),
		createdAt: current.createdAt,
	};
	if (bot.tasks?.some((task) => task.trigger?.kind === 'event' && task.trigger.bot === id))
		throw new Error(phrase('botWaitsSelf'));
	if (nameTaken(bots, current.workspace ?? DEFAULT_WORKSPACE, bot.name, id))
		throw new Error(phrase('botNameTaken', { name: bot.name }));
	const saved = untask(bots.map((item) => (item.id === id ? bot : item)));
	botStore().set('bots', saved);
	return saved.find((item) => item.id === id) ?? bot;
}
