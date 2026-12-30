import { phrase } from '../phrase';
import { isIdle } from './idle';
import { canGoOnline } from './online';
import { checkFilters } from './plain';
import { checkPrograms } from './programs';
import { gitRemote } from './remote';
import { gitRoot } from './root';
import { git } from './run';
import { gitStatus } from './status';

// Fetches the branch's remote and moves the branch on to it. Git refuses when changes that are not committed would be lost, and a
// branch with commits of its own is left as it is. terminals: the folders of the terminals at work.
export async function pullBranch(folder: string, terminals: readonly string[]): Promise<void> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	if (!canGoOnline()) throw new Error(phrase('gitOffline'));
	const { branch } = await gitStatus(root);
	const remote = branch && (await gitRemote(root, branch));
	if (!remote) throw new Error(phrase('gitNoRemote'));
	await checkPrograms(root);
	await checkFilters(root);
	await git(root, ['fetch', '-q', '--no-recurse-submodules', '--', remote.name], 300_000, true);
	const { ahead, behind } = await gitStatus(root);
	if (!behind) return;
	if (ahead) throw new Error(phrase('pullDiverged'));
	if (!isIdle(root, terminals)) throw new Error(phrase('pullBusy'));
	await git(root, ['merge', '-q', '--ff-only', '--no-autostash', '@{upstream}'], 300_000, true);
}
