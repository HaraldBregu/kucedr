import type { PromptAttachment } from './types';
import { scoped } from '@/spaces/scoped';
import { DRAFT_STORAGE_KEY } from './read';
import { MAX_DRAFTS } from '../draft/save';


export function saveDraftAttachments(
	sessionId: string,
	attachments: readonly PromptAttachment[]
): void {
	try {
		const drafts = JSON.parse(localStorage.getItem(scoped(DRAFT_STORAGE_KEY)) ?? '{}') as Record<
			string,
			unknown
		>;
		const next = drafts && typeof drafts === 'object' && !Array.isArray(drafts) ? drafts : {};
		delete next[sessionId];
		next[sessionId] = attachments
			.filter((attachment) => attachment.path)
			.map((attachment) => ({
				path: attachment.path,
				name: attachment.file.name,
				mimeType: attachment.file.type,
			}));
		localStorage.setItem(
			scoped(DRAFT_STORAGE_KEY),
			JSON.stringify(
				Object.fromEntries(
					Object.entries(next)
						.filter(([, entries]) => Array.isArray(entries) && entries.length > 0)
						.slice(-MAX_DRAFTS)
				)
			)
		);
	} catch {
		return;
	}
}
