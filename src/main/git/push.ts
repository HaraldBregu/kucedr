import path from 'node:path';
import { phrase } from '../phrase';
import { isFolder } from '../shared/is_folder';
import { canGoOnline } from './online';
import { checkPrograms } from './programs';
import { gitRemote } from './remote';
import { gitRoot } from './root';
import { git } from './run';
import { sharedGit } from './shared';
import { gitStatus } from './status';

// Pushes the branch under its own name, never by force. A branch that does not follow that name yet does so afterwards.
export async function pushBranch(folder: string): Promise<void> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	if (!canGoOnline()) throw new Error(phrase('gitOffline'));
	const { branch } = await gitStatus(root);
	const remote = branch && (await gitRemote(root, branch));
	if (!remote) throw new Error(phrase('gitNoRemote'));
	await checkPrograms(root);
	// Git LFS uploads its files from a hook, and those do not run here.
	const shared = sharedGit(root);
	if (shared && isFolder(path.join(shared, 'lfs', 'objects'))) throw new Error(phrase('gitLfs'));
	const ref = `refs/heads/${branch}`;
	await git(root, ['push', '-q', '--no-recurse-submodules', ...(remote.follows ? [] : ['--set-upstream']), '--', remote.name, `${ref}:${ref}`], 300_000, true).catch((error: Error) => {
		throw /\((?:fetch first|non-fast-forward)\)/.test(error.message) ? new Error(phrase('pushBehind'), { cause: error }) : error;
	});
}
