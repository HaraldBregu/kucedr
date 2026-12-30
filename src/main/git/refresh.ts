import { phrase } from '../phrase';
import { canGoOnline } from './online';
import { checkPrograms } from './programs';
import { gitRemote } from './remote';
import { gitRoot } from './root';
import { git } from './run';
import { gitStatus } from './status';

// Fetches the branch's remote, which changes no file, and gives the checkout.
export async function fetchBranch(folder: string): Promise<string> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	if (!canGoOnline()) throw new Error(phrase('gitOffline'));
	const { branch } = await gitStatus(root);
	const remote = branch && (await gitRemote(root, branch));
	if (!remote) throw new Error(phrase('gitNoRemote'));
	await checkPrograms(root);
	await git(root, ['fetch', '-q', '--no-recurse-submodules', '--', remote.name], 300_000, true);
	return root;
}
