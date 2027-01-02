import { workspaceFolder } from './folder';
import { readWorkspaces } from './read';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

export function locateWorkspace(id: string, folder: string): void {
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('workspaceNotFound'));
	record.folder = workspaceFolder(folder, id);
	writeWorkspaces(records);
}
