import { rmSync } from 'node:fs';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { botMemory } from './memory';
import { botStore } from './store';
import { unwaitBot } from './unwait';

// The bot's chats stay; with the bot gone they show in the main chat list again. Its memory goes with it.
export function removeBot(id: string): void {
	const bot = botStore().get('bots').find((item) => item.id === id);
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.filter((item) => item.id !== id)
			.map((item) => unwaitBot(item, (other) => other === id))
	);
	if (bot) rmSync(botMemory(resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE), id).memory, { recursive: true, force: true });
}
