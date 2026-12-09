import fs from 'node:fs/promises';
import path from 'node:path';
import { readManifest, unchanged } from './tasks_manifest';
import { walk } from './tasks_walk';
import type { TaskProposalFile } from './tasks_types';

const MAX_COMPARE_BYTES = 5 * 1024 * 1024;

export async function changes(dir: string, source: string): Promise<TaskProposalFile[]> {
	const manifest = await readManifest(dir);
	const work = path.join(dir, 'work');
	const found: TaskProposalFile[] = [];
	for (const [relative, stats] of await walk(work)) {
		const base = manifest[relative];
		if (!base) found.push({ path: relative, status: 'added' });
		else if (!unchanged(stats, base)) {
			const same =
				stats.size === base[0] &&
				stats.size <= MAX_COMPARE_BYTES &&
				(await fs.readFile(path.join(work, relative))).equals(
					await fs.readFile(path.join(source, relative)).catch(() => Buffer.alloc(0))
				);
			if (!same) found.push({ path: relative, status: 'modified' });
		}
	}
	return found.sort((left, right) => left.path.localeCompare(right.path));
}
