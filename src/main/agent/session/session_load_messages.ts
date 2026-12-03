import type { Config } from '../types';
import type { Message } from '../types';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { resolveStoredSessionId } from './session_resolve_stored_session_id';

export function loadMessages(config: Config, sessionId: string, hydrate = true): Message[] {
	const resolvedSessionId = resolveStoredSessionId(
		sessionId,
		config.workspace.sessions,
		'main',
		config.workspace.id
	);
	return loadMessagesBySessionId(resolvedSessionId, config.workspace.sessions, hydrate);
}
