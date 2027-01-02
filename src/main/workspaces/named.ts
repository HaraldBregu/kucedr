import type { WorkspaceInfo } from '../../shared/workspaces_types';
import { listWorkspaces } from './list';

export function namedWorkspace(name: string): WorkspaceInfo | undefined {
	const wanted = name.trim().normalize().toLowerCase();
	return listWorkspaces().find((entry) => entry.name.trim().normalize().toLowerCase() === wanted);
}
