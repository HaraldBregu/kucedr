import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { pendingAnonymous } from './session_pending_anonymous';
import { phrase } from '../../phrase';

export function setAnonymous(sessionId: string, root: string, enabled: boolean): void {
	if (enabled && loadMessagesBySessionId(sessionId, root, false).length > 0)
		throw new Error(phrase('anonymousTooLate'));
	if (enabled) pendingAnonymous.add(sessionId);
	else pendingAnonymous.delete(sessionId);
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) return;
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	const { anonymous: _anonymous, ...rest } = info;
	atomicWriteFile(
		filePath,
		`${JSON.stringify(enabled ? { ...rest, anonymous: true } : rest, null, '\t')}\n`
	);
}
