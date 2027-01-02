import { toTextContent } from '../session/session_to_text_content';
import type { Message } from '../types';

// A report the app saved in the chat reaches the model where it came in. Sent as a system message, it would move to the system prompt.
export function systemMessageInput(message: Message): Message {
	return message.role === 'system'
		? { role: 'user', content: [{ type: 'text', internal: true, text: toTextContent(message.content) }] }
		: message;
}
