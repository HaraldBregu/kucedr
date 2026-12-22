import type { Message } from '../types';

// Chats saved before 2026-12-22 hold the run context as messages; it is part of the system prompt now.
export function isRunContext(message: Message): boolean {
	return Array.isArray(message.content) && message.content.some((block) => block.runContext === true);
}
