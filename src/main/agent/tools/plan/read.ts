import fs from 'node:fs/promises';
import type { Workspace } from '../../../workspaces/types';
import type { JournalEntry } from './entry';
import { journalFile } from './file';

export async function readJournal(workspace: Workspace, id: string): Promise<JournalEntry[]> {
	const { file, local } = journalFile(workspace, id);
	const texts = await Promise.all(
		(file === local ? [file] : [local, file]).map((name) =>
			fs.readFile(name, 'utf8').catch((error: NodeJS.ErrnoException) => {
				if (error.code === 'ENOENT') return '';
				throw error;
			})
		)
	);
	return texts
		.join('')
		.split('\n')
		.filter(Boolean)
		.flatMap((line) => {
			try {
				return [JSON.parse(line) as JournalEntry];
			} catch {
				return [];
			}
		});
}
