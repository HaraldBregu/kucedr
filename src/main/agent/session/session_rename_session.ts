import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { phrase } from '../../phrase';

export function renameSession(sessionId: string, root: string, title: string): void {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) throw new Error(phrase('chatNotFound'));
	const content = readSealed(filePath);
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(content) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, title }, null, '\t')}\n`);
}
