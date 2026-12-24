import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { phrase } from '../../phrase';

export function archiveSession(sessionId: string, root: string, archived: boolean): void {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) throw new Error(phrase('chatNotFound'));
	const content = readSealed(filePath);
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(content) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, archived }, null, '\t')}\n`);
}
