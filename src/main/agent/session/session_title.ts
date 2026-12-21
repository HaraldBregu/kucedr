import type { Message } from '../types';

export function messagesTitle(messages: readonly Message[]): string {
	const text =
		messages
			.filter((message) => message.role === 'user')
			.map((message) =>
				typeof message.content === 'string'
					? message.content
					: message.content
							.map((block) =>
								block.type === 'text' && typeof block.text === 'string' && block.internal !== true
									? block.text
									: ''
							)
							.filter(Boolean)
							.join(' ')
			)
			.find((candidate) => candidate.trim()) ?? '';
	return text.trim().replace(/\s+/g, ' ').slice(0, 60);
}
