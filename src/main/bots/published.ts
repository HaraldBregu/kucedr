import type { PublishedBot } from '../messaging/types';
import { listBots } from './list';

// The bots contacts may reach, one per name across every workspace.
export function publishedBots(): PublishedBot[] {
	const bots = new Map<string, PublishedBot>();
	for (const bot of listBots())
		if (bot.online && !bots.has(bot.name.toLowerCase()))
			bots.set(bot.name.toLowerCase(), { name: bot.name, about: bot.prompt.slice(0, 300) });
	return [...bots.values()];
}
