import type { Bot } from '../../shared/bot';
import { infoFile } from '../agent/session/session_info_file';
import { pendingBots } from '../agent/session/session_pending_bots';
import { readSealed } from '../vault/read';
import { listBots } from './list';

// The bot a chat belongs to, from the start marker or the chat's info.json.
export function sessionBot(sessionsPath: string, sessionId: string): Bot | undefined {
	let id = pendingBots.get(sessionId);
	if (!id)
		try {
			const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { bot?: unknown };
			if (typeof info.bot === 'string') id = info.bot;
		} catch {
			return undefined;
		}
	return id ? listBots().find((bot) => bot.id === id) : undefined;
}
