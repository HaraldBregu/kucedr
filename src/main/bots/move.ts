import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropMemory } from '../memory/drop';
import { resolveWorkspace } from '../workspaces/resolve';
import { freeName } from './free';
import { botMemory } from './memory';
import { placeBot } from './place';
import { botStore } from './store';
import { untask } from './untask';
import { unwaitBot } from './unwait';
import { phrase } from '../phrase';

// The bot's memory goes with it to the other workspace; the caller moves its chats.
export async function moveBot(id: string, target: string): Promise<void> {
	const bot = botStore().get('bots').find((item) => item.id === id);
	if (!bot) throw new Error(phrase('botNotFound'));
	if (bot.status) throw new Error(phrase('botWorking'));
	const from = botMemory(resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE), id).memory;
	const to = botMemory(resolveWorkspace(target), id).memory;
	if (from !== to) for (const folder of [from, to]) await dropMemory(folder);
	if (from !== to && existsSync(from)) {
		mkdirSync(path.dirname(to), { recursive: true });
		if (existsSync(to)) renameSync(to, path.join(from, `earlier-${Date.now()}`));
		renameSync(from, to);
	}
	const bots = botStore().get('bots');
	const name = freeName(bots, target, bot.name, id);
	const moved = bots.map((item) => (item.id === id ? placeBot({ ...item, name, workspace: target }, target) : item));
	const place = new Map(moved.map((item) => [item.id, item.workspace ?? DEFAULT_WORKSPACE]));
	botStore().set(
		'bots',
		untask(moved.map((item) => unwaitBot(item, (other) => (item.id === id || other === id) && place.get(other) !== place.get(item.id))))
	);
}
