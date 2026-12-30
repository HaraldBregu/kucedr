import type { Bot } from '../../shared/bot';
import { botLoops } from './loops';
import { botStore } from './store';

export function listBots(): Bot[] {
	return botStore()
		.get('bots')
		.map((bot) => (bot.status ? { ...bot, status: { ...bot.status, task: botLoops.get(bot.id)?.[0]?.task ?? '' } } : bot));
}
