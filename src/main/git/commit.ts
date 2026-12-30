import { phrase } from '../phrase';
import { checkPrograms } from './programs';
import { gitRoot } from './root';
import { git } from './run';

export async function commitFiles(folder: string, message: string): Promise<void> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	await checkPrograms(root);
	await git(root, ['commit', '-q', `--message=${message}`], 60_000);
}
