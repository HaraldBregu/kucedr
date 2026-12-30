import { scoped } from '@/spaces/scoped';
import { anonymousDrafts } from '../draft/anonymous';

export const DRAFT_STORAGE_KEY = 'kucedr-prompt-attachments';

export function readDraftAttachments(
	sessionId: string,
	workspace?: string
): { path: string; name: string; mimeType: string }[] {
	const anonymous = anonymousDrafts.get(sessionId);
	if (anonymous) return anonymous.attachments ?? [];
	try {
		const drafts = JSON.parse(localStorage.getItem(scoped(DRAFT_STORAGE_KEY, workspace)) ?? '{}') as Record<
			string,
			unknown
		>;
		const entries = drafts?.[sessionId];
		if (!Array.isArray(entries)) return [];
		return entries.filter(
			(entry): entry is { path: string; name: string; mimeType: string } =>
				entry &&
				typeof entry.path === 'string' &&
				typeof entry.name === 'string' &&
				typeof entry.mimeType === 'string'
		);
	} catch {
		return [];
	}
}
