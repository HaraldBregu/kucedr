import fs from 'node:fs/promises';
import path from 'node:path';
import { proposalDir } from './tasks_proposal_dir';

const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export async function pruneProposals(now = Date.now()): Promise<void> {
	const root = proposalDir();
	for (const task of await fs.readdir(root).catch(() => [])) {
		for (const proposal of await fs.readdir(path.join(root, task)).catch(() => [])) {
			const dir = path.join(root, task, proposal);
			const stats = await fs.stat(dir).catch(() => undefined);
			if (stats && now - stats.mtimeMs > MAX_AGE_MS)
				await fs
					.rm(dir, { recursive: true, force: true })
					.catch((error) => console.warn('[Task]', 'An old proposal could not be deleted.', error));
		}
	}
}
