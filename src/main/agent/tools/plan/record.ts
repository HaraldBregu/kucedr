import type { Workspace } from '../../../workspaces/types';
import type { JournalEntry, Verdict } from './entry';
import { appendJournal } from './append';
import { planSpend } from './spend';
import { verdict } from './verdict';

export async function recordJournal(
	workspace: Workspace,
	id: string,
	existing: readonly JournalEntry[],
	entries: readonly JournalEntry[]
): Promise<Verdict> {
	await appendJournal(workspace, id, entries);
	const journal = [...existing, ...entries];
	return verdict(journal, await planSpend(workspace.sessions, journal));
}
