import { randomUUID } from 'node:crypto';
import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { botStore } from './store';
import { currentWorkspace } from '../workspaces/current';

export function createBot(input: BotInput): Bot {
	const bot: Bot = {
		...checkBot(input),
		id: randomUUID(),
		workspace: currentWorkspace().id,
		createdAt: new Date().toISOString(),
	};
	botStore().set('bots', [...botStore().get('bots'), bot]);
	return bot;
}
