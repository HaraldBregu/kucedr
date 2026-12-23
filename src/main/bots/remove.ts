import { rmSync } from 'node:fs';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropMemory } from '../memory/drop';
import { resolveWorkspace } from '../workspaces/resolve';
import { botMemory } from './memory';
import { botStore } from './store';
import { unwaitBot } from './unwait';

// The bot's chats stay; with the bot gone they show in the main chat list again. Its memory goes with it.
export async function removeBot(id: string): Promise<void> {
	const bot = botStore().get('bots').find((item) => item.id === id);
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.filter((item) => item.id !== id)
			.map((item) => unwaitBot(item, (other) => other === id))
	);
	if (!bot) return;
	// A bot of a sealed case can have one from before the case was sealed too, where the other workspaces keep theirs.
	for (const workspace of [bot.workspace ?? DEFAULT_WORKSPACE, DEFAULT_WORKSPACE]) {
		const { memory } = botMemory(resolveWorkspace(workspace), id);
		await dropMemory(memory);
		rmSync(memory, { recursive: true, force: true });
	}
}
