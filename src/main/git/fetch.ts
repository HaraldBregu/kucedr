import { phrase } from '../phrase';
import { isIdle } from './idle';
import { checkFilters } from './plain';
import { fetchBranch } from './refresh';
import { git } from './run';
import { gitStatus } from './status';

// Fetches the branch's remote and moves the branch on to it. Git refuses when changes that are not committed would be lost, and a
// branch with commits of its own is left as it is. terminals: the folders of the terminals at work.
export async function pullBranch(folder: string, terminals: readonly string[]): Promise<void> {
	const root = await fetchBranch(folder);
	const { ahead, behind } = await gitStatus(root);
	if (!behind) return;
	await checkFilters(root);
	if (ahead) throw new Error(phrase('pullDiverged'));
	if (!isIdle(root, terminals)) throw new Error(phrase('pullBusy'));
	await git(root, ['merge', '-q', '--ff-only', '--no-autostash', '@{upstream}'], 300_000, true);
}
