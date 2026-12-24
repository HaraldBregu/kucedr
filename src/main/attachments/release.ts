import { loadMessagesBySessionId } from '../agent/session/session_load_messages_by_session_id';
import { drafted } from './drafted';
import { dropAttachment } from './drop';
import { messageFiles } from './files';
import { held } from './held';
import { pickedFiles } from './picked';
import { sharedFiles } from './shared';
import { unpickFiles } from './unpick';

export function releaseAttachments(sessionId: string, root: string, drafts = drafted()): void {
	const files = [...new Set(messageFiles(loadMessagesBySessionId(sessionId, root, false)))].filter(
		(file) => !drafts.includes(file)
	);
	for (const file of files) void dropAttachment(file).catch(() => undefined);
	const picked = files.filter((file) => pickedFiles().includes(file));
	if (picked.length === 0) return;
	const shared = sharedFiles(picked, sessionId, root);
	const unused = picked.filter((file) => !shared.includes(file));
	if (held.drafts) unpickFiles(unused);
	else held.waiting.push(...unused.map((file) => ({ sessionId, file })));
}
