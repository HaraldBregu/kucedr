import type { Workspace } from '../../../workspaces/types';
import { appendJournal } from './append';
import { readJournal } from './read';

export async function stopPlan(workspace: Workspace, id: string): Promise<void> {
	const entries = await readJournal(workspace, id);
	if (entries.length === 0) throw new Error('No plan has this id.');
	if (entries.some((entry) => entry.type === 'stopped')) return;
	await appendJournal(workspace, id, [
		{ at: new Date().toISOString(), type: 'stopped', reason: 'Stopped by the user from the chat.' },
	]);
}
