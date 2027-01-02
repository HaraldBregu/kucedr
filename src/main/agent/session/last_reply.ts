import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { toTextContent } from './session_to_text_content';

const MAX_CHARS = 1500;

export function lastReply(sessions: string, sessionId: string, limit = MAX_CHARS): string {
	try {
		const reply = loadMessagesBySessionId(sessionId, sessions, false).findLast(
			(message) => message.role === 'assistant'
		);
		return reply ? toTextContent(reply.content).slice(0, limit) : '';
	} catch {
		return '';
	}
}
