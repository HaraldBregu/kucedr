import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { readWorkspaces } from './read';

export function excludedFolders(id: string): string[] {
	if (id === DEFAULT_WORKSPACE) return [];
	const record = readWorkspaces().find((entry) => entry.id === id);
	return (record?.excluded ?? []).map((folder) => path.resolve(record!.folder, folder));
}
