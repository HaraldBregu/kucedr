import { net } from 'electron';
import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { presentWorkspace } from '../workspaces/present';
import { withinWorkspace } from '../workspaces/within';
import { hold } from './hold';
import { listBots } from './list';
import { offline } from './offline';
import { taskedBot } from './tasked';

// Starts a bot's work, at once or, while the network it needs is down, when that is back; only the last start under a key waits.
// coded: a coding agent answers in the chat the work runs in.
export function whenOnline(bot: Bot, taskId: string | undefined, key: string, start: () => boolean, coded = false): boolean {
	const now = listBots().find((item) => item.id === bot.id) ?? bot;
	const task = now.tasks?.find((item) => item.id === taskId);
	// A bot without a model of its own runs on its workspace's.
	const local = (): boolean => withinWorkspace(presentWorkspace(now.workspace ?? DEFAULT_WORKSPACE), () => offline(taskedBot(now, task), coded || task?.harness !== undefined));
	if (net.isOnline() || local()) return start();
	console.info('[Bot]', `${bot.name}: the network is down, so its work waits until it is back.`);
	hold(key, start);
	return true;
}
