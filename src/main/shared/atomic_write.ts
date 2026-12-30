import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Stats } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

export async function atomicWrite(
	filePath: string,
	content: string | Uint8Array,
	signal?: AbortSignal,
	mode?: number,
	original?: Stats
): Promise<void> {
	const temporaryPath = path.join(
		path.dirname(filePath),
		`.${path.basename(filePath)}.${randomUUID()}.tmp`
	);
	// macOS: cp keeps the Finder tags, which fs.copyFile drops, and the creation date follows a modification date set before it.
	const born = process.platform === 'darwin' ? original?.birthtime : undefined;
	try {
		if (born) {
			await promisify(execFile)('/bin/cp', [filePath, temporaryPath], { timeout: 5_000 }).catch(() => undefined);
			await fs.chmod(temporaryPath, 0o600).catch(() => undefined);
		}
		await fs.writeFile(temporaryPath, content, { encoding: 'utf8', flag: born ? 'w' : 'wx', signal, mode });
		if (born) {
			await fs.utimes(temporaryPath, born, born).then(
				() => fs.utimes(temporaryPath, new Date(), new Date()),
				() => undefined
			);
		}
		if (mode !== undefined) await fs.chmod(temporaryPath, mode);
		await fs.rename(temporaryPath, filePath);
	} finally {
		await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
	}
}
