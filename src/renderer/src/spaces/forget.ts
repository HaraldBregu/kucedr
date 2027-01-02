import { frames } from '@/pages/home/terminal/frames';
import type { Layout } from '@/pages/home/terminal/layout';
import { draftSpaces } from '@/pages/home/draft/gone';
import { stored } from '@/pages/home/stored';
import { holdAttachments } from '@/pages/home/attachments/hold';

// Takes out what the windows kept for a workspace that was deleted, such as its terminals, drafts and open chat.
export function forgetSpace(id: string): void {
	// Main ends the workspace's shells itself, except those an earlier version of the app started and none has shown since.
	const terminals = stored<{ groups: string[]; layouts: Record<string, Layout> } | null>('terminal-drawer', null, id);
	for (const group of terminals?.groups ?? [])
		for (const pane of frames(terminals?.layouts[group] ?? group)) void window.terminalAPI.kill({ id: pane.id }).catch(() => undefined);
	draftSpaces.set(id, null);
	for (const key of Object.keys(localStorage)) if (key.endsWith(`@${id}`)) localStorage.removeItem(key);
	holdAttachments();
}
