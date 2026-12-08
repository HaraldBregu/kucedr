import { readSealed } from '../../vault/read';
import type { Message } from '../types';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';
import { isRecord } from './session_is_record';
import { messagesTitle } from './session_title';

const stored = new Map<string, string>();

export function storeTitle(root: string, sessionId: string, messages: readonly Message[]): void {
	const filePath = infoFile(root, sessionId);
	const autoTitle = messagesTitle(messages);
	if (stored.get(filePath) === autoTitle) return;
	let info: unknown;
	try {
		info = JSON.parse(readSealed(filePath));
	} catch {
		return;
	}
	if (!isRecord(info)) return;
	if ((typeof info.autoTitle === 'string' ? info.autoTitle : '') !== autoTitle) {
		atomicWriteFile(filePath, `${JSON.stringify({ ...info, autoTitle }, null, '\t')}\n`);
	}
	stored.set(filePath, autoTitle);
}
