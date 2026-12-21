import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isUuid } from '../agent/session/session_is_uuid';
import { seal } from '../vault/seal';
import { attachmentsFolder } from './folder';

export async function saveAttachment(name: string, data: Uint8Array, sessionId: string): Promise<string> {
	const folder = path.join(attachmentsFolder(), ...(isUuid(sessionId) ? [sessionId] : []), randomUUID());
	await mkdir(folder, { recursive: true, mode: 0o700 });
	const file = path.join(folder, path.basename(name) || 'attachment');
	await writeFile(file, seal(data), { mode: 0o600 });
	return file;
}
