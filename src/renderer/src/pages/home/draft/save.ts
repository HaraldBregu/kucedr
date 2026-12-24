import { scoped } from '@/spaces/scoped';
import { DRAFTS_STORAGE_KEY, drafts } from './all';
import { anonymousDrafts } from './anonymous';

export const MAX_DRAFTS = 20;
const MAX_DRAFT_LENGTH = 50_000;
const MAX_DRAFT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function saveDraft(sessionId: string, text: string, workspace?: string): void {
	const anonymous = anonymousDrafts.get(sessionId);
	if (anonymous) {
		anonymous.text = text;
		return;
	}
	try {
		const current = drafts(workspace);
		const kept = text.trim() ? text.slice(0, MAX_DRAFT_LENGTH) : '';
		if ((current[sessionId]?.text ?? '') === kept) return;
		const now = Date.now();
		const entries = Object.entries(current).filter(
			([id, draft]) => id !== sessionId && now - draft.at < MAX_DRAFT_AGE_MS
		);
		if (kept) entries.push([sessionId, { text: kept, at: now }]);
		localStorage.setItem(
			scoped(DRAFTS_STORAGE_KEY, workspace),
			JSON.stringify(
				Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, MAX_DRAFTS))
			)
		);
	} catch {
		return;
	}
}
