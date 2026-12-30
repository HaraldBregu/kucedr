import type { ChatHarness } from '@shared/coding_types';
import { scoped } from '@/spaces/scoped';
import { MAX_DRAFTS } from '../draft/save';
import { stored } from '../stored';

export const UNSENT_KEY = 'unsent-bot-chats';

export interface UnsentChat {
	readonly bot?: string;
	readonly harness?: ChatHarness;
}

// The bot of a new chat and the coding agent picked in it, which main forgets with a restart until a message is saved. Without a
// bot the chat is taken out. Whether the chat is kept as one never sent.
export function keepUnsent(sessionId: string, change: UnsentChat): boolean {
	const { [sessionId]: known, ...rest } = stored<Record<string, UnsentChat>>(UNSENT_KEY, {});
	const chat = { ...known, ...change };
	if (!known && !chat.bot) return false;
	try {
		localStorage.setItem(
			scoped(UNSENT_KEY),
			JSON.stringify(Object.fromEntries(Object.entries({ ...rest, ...(chat.bot ? { [sessionId]: chat } : {}) }).slice(-MAX_DRAFTS)))
		);
	} catch {
		return false;
	}
	return chat.bot !== undefined;
}
