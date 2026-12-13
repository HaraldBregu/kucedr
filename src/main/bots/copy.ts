import { randomUUID } from 'node:crypto';
import type { Bot } from '../../shared/bot';
import { resolveWorkspace } from '../workspaces/resolve';
import { botStore } from './store';

// A new bot in the other workspace with the same setup; memory, chats and runs stay with the original.
export function copyBot(id: string, target: string): Bot {
	const bots = botStore().get('bots');
	const bot = bots.find((item) => item.id === id);
	if (!bot) throw new Error('Bot not found.');
	const { status: _status, runs: _runs, ...rest } = bot;
	const copy: Bot = { ...rest, id: randomUUID(), workspace: resolveWorkspace(target).id, createdAt: new Date().toISOString() };
	botStore().set('bots', [...bots, copy]);
	return copy;
}
