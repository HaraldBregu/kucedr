import fs from 'node:fs/promises';
import { changes } from './tasks_changes';
import { diff } from './tasks_diff';
import { digest } from './tasks_digest';
import type { TaskProposal } from './tasks_types';

export async function collect(id: string, dir: string, source: string): Promise<TaskProposal | undefined> {
	try {
		const found = await changes(dir, source);
		if (found.length > 0) {
			return {
				id,
				state: 'pending',
				folder: source,
				files: found,
				...(await diff(dir, source, found)),
				digest: (await digest(dir, found)).digest,
			};
		}
	} catch (error) {
		console.error('[Task]', 'Could not collect the proposed changes.', error);
	}
	await fs.rm(dir, { recursive: true, force: true });
	return undefined;
}
