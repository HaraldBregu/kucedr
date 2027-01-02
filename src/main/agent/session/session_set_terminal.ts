import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import type { SessionTerminal } from './session_terminal';

export function setSessionTerminal(sessionId: string, root: string, terminal: SessionTerminal): void {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) return;
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		info = { pinned: true };
	}
	if (JSON.stringify(info.terminal) === JSON.stringify(terminal)) return;
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, terminal }, null, '\t')}\n`);
}
