import { scoped } from '@/spaces/scoped';
import { DRAFTS_STORAGE_KEY, drafts } from './all';
import { anonymousDrafts } from './anonymous';

export const MAX_DRAFTS = 20;
// The drafts share the browser's storage with everything else the window keeps, so all of them together stay within this.
const MAX_DRAFTS_LENGTH = 1_000_000;
const MAX_DRAFT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function saveDraft(sessionId: string, text: string, workspace?: string): void {
	const anonymous = anonymousDrafts.get(sessionId);
	if (anonymous) {
		anonymous.text = text;
		return;
	}
	try {
		const current = drafts(workspace);
		const kept = text.trim() ? text.slice(0, MAX_DRAFTS_LENGTH) : '';
		if ((current[sessionId]?.text ?? '') === kept) return;
		const now = Date.now();
		const entries = Object.entries(current).filter(
			([id, draft]) => id !== sessionId && now - draft.at < MAX_DRAFT_AGE_MS
		);
		if (kept) entries.push([sessionId, { text: kept, at: now }]);
		let room = MAX_DRAFTS_LENGTH;
		const fitting = entries
			.sort((a, b) => b[1].at - a[1].at)
			.slice(0, MAX_DRAFTS)
			.filter(([, draft]) => draft.text.length <= room && (room -= draft.text.length) >= 0);
		localStorage.setItem(scoped(DRAFTS_STORAGE_KEY, workspace), JSON.stringify(Object.fromEntries(fitting)));
	} catch {
		return;
	}
}
