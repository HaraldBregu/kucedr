import { rmSync } from 'node:fs';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropMemory } from '../memory/drop';
import { buildWorkspace } from '../workspaces/build';
import { resolveWorkspace } from '../workspaces/resolve';
import { botMemory } from './memory';
import { botStore } from './store';
import { untask } from './untask';
import { unwaitBot } from './unwait';

// The bot's chats stay; with the bot gone they show in the main chat list again. Its memory goes with it.
export async function removeBot(id: string): Promise<void> {
	const bot = botStore().get('bots').find((item) => item.id === id);
	botStore().set(
		'bots',
		untask(
			botStore()
				.get('bots')
				.filter((item) => item.id !== id)
				.map((item) => unwaitBot(item, (other) => other === id))
		)
	);
	if (!bot) return;
	const { id: home, root, files } = resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE);
	for (const sealed of [false, true]) {
		const { memory } = botMemory(buildWorkspace(home, root, files, sealed), id);
		await dropMemory(memory);
		rmSync(memory, { recursive: true, force: true });
	}
}
