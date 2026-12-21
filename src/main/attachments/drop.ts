import { rm, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { staged } from './staged';

export async function dropAttachment(filePath: string): Promise<void> {
	if (!staged(filePath)) return;
	await rm(filePath, { force: true });
	await rmdir(path.dirname(filePath)).catch(() => undefined);
}
