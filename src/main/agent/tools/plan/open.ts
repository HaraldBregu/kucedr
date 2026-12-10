import type { Workspace } from '../../../workspaces/types';
import type { JournalEntry } from './entry';
import { readJournal } from './read';

export async function openJournal(workspace: Workspace, id: string): Promise<JournalEntry[]> {
	const entries = await readJournal(workspace, id);
	if (entries.some((entry) => entry.type === 'stopped'))
		throw new Error('The user stopped this plan. Nothing more is recorded for it; ask the user what to do next.');
	return entries;
}
