import { holdAttachments } from '@/pages/home/attachments/hold';
import { DRAFT_STORAGE_KEY } from '@/pages/home/attachments/read';
import { DRAFTS_STORAGE_KEY } from '@/pages/home/draft/all';
import { draftSpaces } from '@/pages/home/draft/gone';
import { stored } from '@/pages/home/stored';
import { scoped } from './scoped';

// The unsent messages of chats go with them to their new workspace.
export function moveDrafts(chats: readonly string[], from: string, to: string): void {
	for (const chat of chats) draftSpaces.set(chat, to);
	for (const key of [DRAFTS_STORAGE_KEY, DRAFT_STORAGE_KEY]) {
		const entries = Object.entries(stored<Record<string, unknown>>(key, {}, from));
		const moved = entries.filter(([chat]) => chats.includes(chat));
		if (!moved.length) continue;
		localStorage.setItem(scoped(key, from), JSON.stringify(Object.fromEntries(entries.filter(([chat]) => !chats.includes(chat)))));
		localStorage.setItem(scoped(key, to), JSON.stringify({ ...Object.fromEntries(moved), ...stored<Record<string, unknown>>(key, {}, to) }));
	}
	holdAttachments();
}
