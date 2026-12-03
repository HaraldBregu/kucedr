import type { Message } from '../agent/types';
import { dropAttachment } from './drop';
import { unpickFiles } from './unpick';

export function releaseAttachments(messages: readonly Message[]): void {
	const paths = messages.flatMap((message) =>
		typeof message.content === 'string'
			? []
			: message.content.flatMap((block) =>
					['text_file', 'image', 'document', 'file'].includes(block.type) && typeof block.path === 'string'
						? [block.path]
						: []
				)
	);
	unpickFiles(paths);
	for (const filePath of paths) void dropAttachment(filePath).catch(() => undefined);
}
