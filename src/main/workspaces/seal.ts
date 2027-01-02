import {
	rescheduleRagIndexing,
	unscheduleRagIndexing,
} from '../agent/knowledge/rag/rag_schedule';
import { paneDownloads, paneTabs } from '../agent/tools/web/browser/pane';
import { readWorkspaces } from './read';
import { resolveWorkspace } from './resolve';
import { withinWorkspace } from './within';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

// Sealing starts the case with empty memory, knowledge and Library of its own; unsealing returns it
// to the shared ones. Nothing is copied either way, and what the sealed case kept stays on disk.
export function setSealed(id: string, sealed: boolean): void {
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('sealOwnFolder'));
	if (!sealed) withinWorkspace(id, unscheduleRagIndexing);
	if (sealed) record.sealed = true;
	else delete record.sealed;
	writeWorkspaces(records);
	const workspace = resolveWorkspace(id);
	for (const open of [...paneTabs.values(), ...paneDownloads]) if (open.workspace.id === id) open.workspace = workspace;
	if (sealed) withinWorkspace(id, rescheduleRagIndexing);
}
