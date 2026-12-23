import { workspaceName } from './name';
import { readWorkspaces } from './read';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

export function renameWorkspace(id: string, name: string): void {
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('workspaceNotFound'));
	record.name = workspaceName(
		name,
		records.filter((entry) => entry !== record)
	);
	writeWorkspaces(records);
}
