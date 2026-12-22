import type { Message } from '../agent/types';
import { loadMessagesBySessionId } from '../agent/session/session_load_messages_by_session_id';
import { VaultError } from '../vault/error';

export function said(sessionId: string, sessions: string): Message[] {
	try {
		return loadMessagesBySessionId(sessionId, sessions, false);
	} catch (error) {
		if (!(error instanceof VaultError && error.damaged)) throw error;
		return [];
	}
}
