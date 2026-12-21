import type { Message } from '../types';

export function isSkillMessage(message: Message): boolean {
	return (
		Array.isArray(message.content) &&
		message.content.some((block) => block.internal && block.kind === 'skill')
	);
}
