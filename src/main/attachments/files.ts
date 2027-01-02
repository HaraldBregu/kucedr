import type { Message } from '../agent/types';

export function messageFiles(messages: readonly Message[]): string[] {
	return messages.flatMap((message) =>
		typeof message.content === 'string'
			? []
			: message.content.flatMap((block) =>
					['text_file', 'image', 'document', 'file'].includes(block.type) && typeof block.path === 'string'
						? [block.path]
						: []
				)
	);
}
