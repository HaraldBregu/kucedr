import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { drafted } from './drafted';
import { dropAttachment } from './drop';
import { attachmentsFolder } from './folder';
import { held } from './held';

export function clearAttachments(sessionId: string): void {
	const folder = path.join(attachmentsFolder(), sessionId);
	if (!held.drafts || !existsSync(folder)) return;
	const drafts = drafted();
	for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
		const file = path.join(entry.parentPath, entry.name);
		if (entry.isFile() && !drafts.includes(file)) void dropAttachment(file).catch(() => undefined);
	}
}
