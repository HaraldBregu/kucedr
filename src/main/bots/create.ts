import { randomUUID } from 'node:crypto';
import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { botStore } from './store';
import { nameTaken } from './taken';
import { currentWorkspace } from '../workspaces/current';
import { phrase } from '../phrase';

export function createBot(input: BotInput): Bot {
	const bots = botStore().get('bots');
	const workspace = currentWorkspace().id;
	const bot: Bot = {
		...checkBot(input),
		id: randomUUID(),
		workspace,
		createdAt: new Date().toISOString(),
	};
	if (nameTaken(bots, workspace, bot.name)) throw new Error(phrase('botNameTaken', { name: bot.name }));
	botStore().set('bots', [...bots, bot]);
	return bot;
}
