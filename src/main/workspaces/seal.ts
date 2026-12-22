import {
	rescheduleRagIndexing,
	unscheduleRagIndexing,
} from '../agent/knowledge/rag/rag_schedule';
import { readWorkspaces } from './read';
import { withinWorkspace } from './within';
import { writeWorkspaces } from './write';

// Sealing starts the case with empty memory, knowledge and Library of its own; unsealing returns it
// to the shared ones. Nothing is copied either way, and what the sealed case kept stays on disk.
export function setSealed(id: string, sealed: boolean): void {
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error('Only a workspace with its own folder can be a sealed case.');
	if (!sealed) withinWorkspace(id, unscheduleRagIndexing);
	if (sealed) record.sealed = true;
	else delete record.sealed;
	writeWorkspaces(records);
	if (sealed) withinWorkspace(id, rescheduleRagIndexing);
}
