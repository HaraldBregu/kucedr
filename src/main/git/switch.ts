import { repository } from '../coding/repository';
import { phrase } from '../phrase';
import { realPath } from '../shared/real_path';
import { gitBranches } from './branches';
import { checkBranchName } from './name';
import { checkFilters } from './plain';
import { gitRoot } from './root';
import { git } from './run';
import { runFolders } from './work';

// Switches a folder to a branch; a name no branch has becomes a new one from the folder's commit. Git takes changes that are not
// committed along, and refuses when they would be lost. terminals: the folders of the terminals at work.
export async function switchBranch(from: string, branch: string, terminals: readonly string[]): Promise<void> {
	const root = gitRoot(from);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	await checkBranchName(root, branch);
	await checkFilters(root);
	const found = (await gitBranches(root)).find((item) => item.name === branch);
	const here = realPath(root);
	const working = [...runFolders.values(), ...terminals].some((folder) => {
		const other = repository(folder);
		return other !== undefined && realPath(other) === here;
	});
	if (working) throw new Error(phrase('branchBusy'));
	await git(
		root,
		['switch', ...(!found ? ['--no-track', '-c', branch] : found.remote ? ['--track', '-c', branch, `refs/remotes/${found.remote}/${branch}`] : [branch])],
		300_000
	);
}
