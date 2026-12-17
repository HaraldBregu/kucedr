import { scoped } from '@/spaces/scoped';
import { DRAFT_STORAGE_KEY } from './read';

export function moveDraftAttachments(from: string, to: string): void {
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
	} catch {
		return;
	}
}
