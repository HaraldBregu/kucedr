import { readDraftAttachments } from './read';
import { saveDraftAttachments } from './save';
import type { PromptAttachment } from './types';

export function appendDraftAttachments(
	sessionId: string,
	attachments: readonly PromptAttachment[]
): void {
	saveDraftAttachments(sessionId, [
		...readDraftAttachments(sessionId).map(
			(entry): PromptAttachment => ({
				id: entry.path,
				kind: 'file',
				file: new File([], entry.name, { type: entry.mimeType }),
				path: entry.path,
			})
		),
		...attachments,
	]);
}
