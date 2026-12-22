import type { WorkspaceInfo } from '../../shared/workspaces_types';
import { listWorkspaces } from './list';

const plain = (name: string): string => name.trim().normalize().toLowerCase();

export function namedWorkspace(name: string): WorkspaceInfo | undefined {
	return listWorkspaces().find((entry) => plain(entry.name) === plain(name));
}
