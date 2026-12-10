import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Workspace } from '../../../workspaces/types';
import type { JournalEntry } from './entry';
import { journalFile } from './file';

export async function appendJournal(
	workspace: Workspace,
	id: string,
	entries: readonly JournalEntry[]
): Promise<void> {
	const { file, local } = journalFile(workspace, id);
	await fs.mkdir(path.dirname(file), { recursive: true });
	const moved =
		file === local
			? ''
			: await fs.readFile(local, 'utf8').catch((error: NodeJS.ErrnoException) => {
					if (error.code === 'ENOENT') return '';
					throw error;
				});
	const handle = await fs.open(
		file,
		constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW,
		0o600
	);
	try {
		await handle.writeFile(moved + entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
	} finally {
		await handle.close();
	}
	if (moved) await fs.rm(local, { force: true });
}
