import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { holdAttachments } from '@/pages/home/attachments/hold';
import { moveDrafts } from './drafts';

// What the app window keeps of a deleted workspace goes with it. The unsent messages of the chats that moved to Personal go there with them.
export function forgetSpace(id: string, moved: readonly string[]): void {
	moveDrafts(moved, id, DEFAULT_WORKSPACE);
	for (const key of Object.keys(localStorage)) if (key.endsWith(`@${id}`)) localStorage.removeItem(key);
	holdAttachments();
}
