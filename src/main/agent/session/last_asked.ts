import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { toTextContent } from './session_to_text_content';

// The last message a chat was given, the app's own included but for those that start with one of skip.
export function lastAsked(sessions: string, sessionId: string, skip: readonly string[]): string | undefined {
	return loadMessagesBySessionId(sessionId, sessions, false)
		.map(({ role, content }) => (role === 'user' || role === 'system' ? toTextContent(content) : ''))
		.findLast((text) => text && !skip.some((start) => text.startsWith(start)));
}
