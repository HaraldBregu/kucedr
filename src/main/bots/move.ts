import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropMemory } from '../memory/drop';
import { resolveWorkspace } from '../workspaces/resolve';
import { freeName } from './free';
import { botMemory } from './memory';
import { placeBot } from './place';
import { botStore } from './store';
import { unwaitBot } from './unwait';

// The bot's memory goes with it to the other workspace; the caller moves its chats.
export async function moveBot(id: string, target: string): Promise<void> {
	const bot = botStore().get('bots').find((item) => item.id === id);
	if (!bot) throw new Error('Bot not found.');
	if (bot.status) throw new Error('The bot is working. Move it when it is done.');
	const from = botMemory(resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE), id).memory;
	const to = botMemory(resolveWorkspace(target), id).memory;
	if (from !== to) for (const folder of [from, to]) await dropMemory(folder);
	if (from !== to && existsSync(from)) {
		mkdirSync(path.dirname(to), { recursive: true });
		// What it kept there before its workspace became a sealed case, or after, goes along beside what it keeps now.
		if (existsSync(to)) renameSync(to, path.join(from, `earlier-${Date.now()}`));
		renameSync(from, to);
	}
	const bots = botStore().get('bots');
	const name = freeName(bots, target, bot.name, id);
	const moved = bots.map((item) => (item.id === id ? placeBot({ ...item, name, workspace: target }, target) : item));
	const place = new Map(moved.map((item) => [item.id, item.workspace ?? DEFAULT_WORKSPACE]));
	botStore().set(
		'bots',
		moved.map((item) => unwaitBot(item, (other) => (item.id === id || other === id) && place.get(other) !== place.get(item.id)))
	);
}
