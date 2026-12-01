import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { attachmentsFolder } from './folder';

export async function saveAttachment(name: string, data: Uint8Array): Promise<string> {
	const folder = path.join(attachmentsFolder(), randomUUID());
	await mkdir(folder, { recursive: true, mode: 0o700 });
	const file = path.join(folder, path.basename(name) || 'attachment');
	await writeFile(file, data, { mode: 0o600 });
	return file;
}
