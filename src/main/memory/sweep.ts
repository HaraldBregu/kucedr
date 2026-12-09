import fs from 'node:fs/promises';
import path from 'node:path';

export async function sweepLeftovers(root: string): Promise<void> {
	const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
	await Promise.all(
		entries
			.filter((entry) => entry.isFile() && /^\..+\.tmp$/.test(entry.name))
			.map((entry) => fs.rm(path.join(root, entry.name), { force: true }))
	);
}
