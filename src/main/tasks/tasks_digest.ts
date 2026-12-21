import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TaskProposalFile } from './tasks_types';

export async function digest(
	dir: string,
	files: TaskProposalFile[]
): Promise<{ digest: string; hashes: string[] }> {
	const all = createHash('sha256');
	const hashes: string[] = [];
	for (const file of files) {
		const hash = createHash('sha256')
			.update(await fs.readFile(path.join(dir, 'work', file.path)))
			.digest('hex');
		hashes.push(hash);
		all.update(JSON.stringify([file.path, file.status, hash]));
	}
	return { digest: all.digest('hex'), hashes };
}
