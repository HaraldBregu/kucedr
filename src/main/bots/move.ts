import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { freeName } from './free';
import { botMemory } from './memory';
import { botStore } from './store';
import { unwaitBot } from './unwait';
import { phrase } from '../phrase';

// The bot's memory goes with it to the other workspace; the caller moves its chats.
export function moveBot(id: string, target: string): void {
	const bots = botStore().get('bots');
	const bot = bots.find((item) => item.id === id);
	if (!bot) throw new Error(phrase('botNotFound'));
	if (bot.status) throw new Error(phrase('botWorking'));
	const from = botMemory(resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE), id).memory;
	const to = botMemory(resolveWorkspace(target), id).memory;
	if (from !== to && existsSync(from)) {
		mkdirSync(path.dirname(to), { recursive: true });
		renameSync(from, to);
	}
	const name = freeName(bots, target, bot.name, id);
	const moved = bots.map((item) => (item.id === id ? { ...item, name, workspace: target } : item));
	const place = new Map(moved.map((item) => [item.id, item.workspace ?? DEFAULT_WORKSPACE]));
	botStore().set(
		'bots',
		moved.map((item) => unwaitBot(item, (other) => (item.id === id || other === id) && place.get(other) !== place.get(item.id)))
	);
}
