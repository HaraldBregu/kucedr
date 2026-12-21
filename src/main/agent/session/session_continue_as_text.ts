import { existsSync } from 'node:fs';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { infoType } from './session_info_type';

export function continueAsText(sessionId: string, root: string): boolean {
	const filePath = infoFile(root, sessionId);
	if (!existsSync(filePath)) return false;
	let info: Record<string, unknown>;
	try {
		info = JSON.parse(readSealed(filePath)) as Record<string, unknown>;
	} catch {
		return false;
	}
	if (infoType(info) !== 'voice') return false;
	atomicWriteFile(filePath, `${JSON.stringify({ ...info, type: 'main' }, null, '\t')}\n`);
	return true;
}
