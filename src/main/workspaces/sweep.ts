import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';

export const REMOVED = 'kucedr-removed';

export async function sweepPartitions(): Promise<void> {
	const root = path.join(app.getPath('sessionData'), 'Partitions');
	for (const name of await readdir(root).catch(() => []))
		if (existsSync(path.join(root, name, REMOVED)))
			await rm(path.join(root, name), { recursive: true, force: true });
}
