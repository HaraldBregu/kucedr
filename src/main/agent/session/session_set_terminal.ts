import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';

export function setSessionTerminal(sessionId: string, root: string, terminal: string): void {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) return;
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = {};
	}
	if (info.terminal === terminal) return;
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, terminal }, null, '\t')}\n`);
}
