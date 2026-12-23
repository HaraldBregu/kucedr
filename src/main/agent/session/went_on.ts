import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { toTextContent } from './session_to_text_content';

// Whether a chat went on after a message the app gave it: the user has written since, or it was answered.
export function wentOn(sessions: string, sessionId: string, text: string): boolean {
	const messages = loadMessagesBySessionId(sessionId, sessions, false);
	const at = messages.findLastIndex(({ role, content }) => role === 'system' && toTextContent(content).includes(text));
	return at >= 0 && messages.slice(at + 1).some(({ role, toolCalls }) => role === 'user' || (role === 'assistant' && !toolCalls?.length));
}
