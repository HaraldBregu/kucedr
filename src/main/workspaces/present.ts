import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { readWorkspaces } from './read';

export function presentWorkspace(id: string): string {
	return readWorkspaces().some((entry) => entry.id === id) ? id : DEFAULT_WORKSPACE;
}
