import { phrase } from '../phrase';
import { git } from './run';

export async function checkBranchName(root: string, branch: string): Promise<void> {
	const valid = !branch.startsWith('-') && branch !== 'HEAD' && (await git(root, ['check-ref-format', `refs/heads/${branch}`]).then(() => true, () => false));
	if (!valid) throw new Error(phrase('worktreeName', { branch }));
}
