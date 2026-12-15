import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';

export function nameTaken(bots: Bot[], workspace: string, name: string, self?: string): boolean {
	const key = name.trim().toLowerCase();
	return bots.some((bot) => bot.id !== self && (bot.workspace ?? DEFAULT_WORKSPACE) === workspace && bot.name.trim().toLowerCase() === key);
}
