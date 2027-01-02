import type { MemoryRoute } from '../../../shared/memory_types';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { sessionModel } from './session_session_model';

export function lastModel(sessions: string, sessionId: string): MemoryRoute | undefined {
	try {
		const kept = sessionModel(sessions, sessionId, 'lastModel');
		if (kept) return kept;
		const reply = loadMessagesBySessionId(sessionId, sessions, false).findLast((message) => message.usage?.context);
		const context = reply?.usage?.context;
		return context && { providerId: context.providerId, modelId: context.modelId };
	} catch {
		return undefined;
	}
}
