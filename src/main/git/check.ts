import path from 'node:path';
import { isRedirected } from '../agent/permissions/redirected';
import { checkFolder } from '../bots/folder';
import { repository } from '../coding/repository';
import { phrase } from '../phrase';
import { currentWorkspace } from '../workspaces/current';
import { excludedFolders } from '../workspaces/excluded';
import { sharedGit } from './shared';

// A chat's worktree takes the place of its folder, so it keeps to what a bot's folder may be. A worktree has every folder of the
// repository, those the user excluded from the workspace too, so such a repository gets none.
export function checkTree(folder: string, shared: string): void {
	checkFolder(folder, 'worktree');
	if (isRedirected(shared, [path.dirname(shared)])) throw new Error(phrase('worktreeFolderLink', { folder: shared }));
	const excludes = excludedFolders(currentWorkspace().id).some((excluded) => {
		const root = repository(path.dirname(excluded));
		return root !== undefined && sharedGit(root) === shared;
	});
	if (excludes) throw new Error(phrase('worktreeExcluded'));
}
