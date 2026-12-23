import { scoped } from '@/spaces/scoped';
import { DRAFTS_STORAGE_KEY, drafts } from './all';

export const MAX_DRAFTS = 20;
const MAX_DRAFT_LENGTH = 50_000;
const MAX_DRAFT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function saveDraft(sessionId: string, text: string, workspaceId?: string): void {
	try {
		const current = drafts(workspaceId);
		const kept = text.trim() ? text.slice(0, MAX_DRAFT_LENGTH) : '';
		if ((current[sessionId]?.text ?? '') === kept) return;
		const now = Date.now();
		const entries = Object.entries(current).filter(
			([id, draft]) => id !== sessionId && now - draft.at < MAX_DRAFT_AGE_MS
		);
		if (kept) entries.push([sessionId, { text: kept, at: now }]);
		localStorage.setItem(
			scoped(DRAFTS_STORAGE_KEY, workspaceId),
			JSON.stringify(
				Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, MAX_DRAFTS))
			)
		);
	} catch {
		return;
	}
}
