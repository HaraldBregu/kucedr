import { isBroadTarget } from '../agent/permissions/broad';
import { getPermissions } from '../agent/agent_store';
import { isRedirected } from '../agent/permissions/redirected';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { currentWorkspace } from '../workspaces/current';
import { excludedFolders } from '../workspaces/excluded';
import { readWorkspaces } from '../workspaces/read';
import { phrase } from '../phrase';

// A bot's or a background task's folder takes the place of its workspace's files and is trusted as they are, so it keeps to what a
// workspace folder may be: not the home folder or one above it, not Kucedr's own data and not another workspace's folder. Run in
// the bot's or task's workspace.
export function checkFolder(folder: string, of: 'bot' | 'task' | 'worktree' = 'bot'): void {
	const { id } = currentWorkspace();
	if (isRedirected(folder, getPermissions().exec.allow.map((rule) => rule.root)))
		throw new Error(phrase(`${of}FolderLink`, { folder }));
	if (
		isBroadTarget(folder) ||
		readWorkspaces().some((record) => record.id !== id && (samePathOrWithin(folder, record.folder) || samePathOrWithin(record.folder, folder)))
	)
		throw new Error(phrase(`${of}FolderForbidden`, { folder }));
	if (excludedFolders(id).some((excluded) => samePathOrWithin(folder, excluded)))
		throw new Error(phrase(`${of}FolderExcluded`, { folder }));
}
