import { scoped } from '@/spaces/scoped';
import { holdAttachments } from './hold';
import { DRAFT_STORAGE_KEY } from './read';

export const draftMoves: { from: string; to: string }[] = [];

export function moveDraftAttachments(from: string, to: string): void {
	draftMoves.push({ from, to });
	try {
		const drafts = JSON.parse(localStorage.getItem(scoped(DRAFT_STORAGE_KEY)) ?? '{}') as Record<
			string,
			unknown
		> | null;
		const entries = drafts?.[from];
		if (!drafts || !Array.isArray(entries) || entries.length === 0) return;
		delete drafts[from];
		drafts[to] = entries;
		localStorage.setItem(scoped(DRAFT_STORAGE_KEY), JSON.stringify(drafts));
		holdAttachments();
	} catch {
		return;
	}
}
