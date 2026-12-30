import { scoped } from '@/spaces/scoped';
import { holdAttachments } from '../attachments/hold';
import { DRAFT_STORAGE_KEY } from '../attachments/read';
import { stored } from '../stored';
import { DRAFTS_STORAGE_KEY } from './all';
import { anonymousDrafts } from './anonymous';
import { draftSpaces } from './gone';

export function forgetDraft(sessionId: string, workspace?: string): void {
	draftSpaces.set(sessionId, null);
	anonymousDrafts.delete(sessionId);
	for (const key of [DRAFTS_STORAGE_KEY, DRAFT_STORAGE_KEY]) {
		const drafts = stored<Record<string, unknown>>(key, {}, workspace);
		if (!(sessionId in drafts)) continue;
		delete drafts[sessionId];
		localStorage.setItem(scoped(key, workspace), JSON.stringify(drafts));
	}
	holdAttachments();
}
