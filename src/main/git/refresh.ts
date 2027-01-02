import { phrase } from '../phrase';
import { canGoOnline } from './online';
import { checkPrograms } from './programs';
import { gitRemote } from './remote';
import { gitRoot } from './root';
import { git } from './run';
import { gitStatus } from './status';

// Fetches the branch's remote, which changes no file, and gives the checkout. Branches deleted there are forgotten here, unless the
// remote is set to write over the branches here, as a mirror does: those would be deleted.
export async function fetchBranch(folder: string): Promise<string> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	if (!canGoOnline()) throw new Error(phrase('gitOffline'));
	const { branch } = await gitStatus(root);
	const remote = branch && (await gitRemote(root, branch));
	if (!remote) throw new Error(phrase('gitNoRemote'));
	await checkPrograms(root);
	const targets = (await git(root, ['config', '--get-all', `remote.${remote.name}.fetch`]).catch(() => '')).split('\n').filter((spec) => spec.includes(':'));
	const prune = targets.every((spec) => spec.split(':')[1].startsWith('refs/remotes/'));
	await git(root, ['fetch', '-q', prune ? '--prune' : '--no-prune', '--no-recurse-submodules', '--', remote.name], 300_000, true);
	return root;
}
