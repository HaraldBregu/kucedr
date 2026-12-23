import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { readWorkspaces } from './read';

// A workspace by id, or Personal when it was removed: the chats kept from it are there.
export function presentWorkspace(id: string): string {
	return readWorkspaces().some((entry) => entry.id === id) ? id : DEFAULT_WORKSPACE;
}
