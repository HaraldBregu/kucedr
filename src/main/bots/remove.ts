import { rmSync } from 'node:fs';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropMemory } from '../memory/drop';
import { userDataLocation } from '../shared/user_data_location';
import { buildWorkspace } from '../workspaces/build';
import { readWorkspaces } from '../workspaces/read';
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
	// In the shared place and in every sealed case: a case it worked in and was moved out of, or one unsealed since, kept its own.
	const root = userDataLocation();
	const folders = [DEFAULT_WORKSPACE, ...readWorkspaces().map((entry) => entry.id)].flatMap((workspace) =>
		[false, true].map((sealed) => botMemory(buildWorkspace(workspace, root, '', sealed), id).memory)
	);
	for (const memory of new Set(folders)) {
		await dropMemory(memory);
		rmSync(memory, { recursive: true, force: true });
	}
}
