import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { toTextContent } from './session_to_text_content';

// since: when what the text tells of ended, for a chat can have had one with the same words before.
export function wentOn(sessions: string, sessionId: string, text: string, since: number): boolean {
	const messages = loadMessagesBySessionId(sessionId, sessions, false);
	const at = messages.findLastIndex(
		({ role, content, createdAtMs = 0 }) => role === 'system' && createdAtMs >= since && toTextContent(content).includes(text)
	);
	return at >= 0 && messages.slice(at + 1).some(({ role, toolCalls }) => role === 'user' || (role === 'assistant' && !toolCalls?.length));
}
