import type { Message } from '../types';
import { toTextContent } from './session_to_text_content';

// Chats saved before 2026-12-23 hold what the app told the model as the user's messages. The reports stay, as system messages.
export function fromStored(message: Message): Message[] {
	const { role, content } = message;
	if (role !== 'user' || typeof content === 'string' || !content.length || !content.every((block) => block.internal === true))
		return [message];
	return content.some((block) => block.kind === 'coding') ? [{ role: 'system', content: toTextContent(content) }] : [];
}
