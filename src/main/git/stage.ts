import { phrase } from '../phrase';
import { checkFilters } from './plain';
import { gitRoot } from './root';
import { git } from './run';

// Adds files to the next commit, or takes them out of it again; every changed file without paths.
export async function stageFiles(folder: string, paths: readonly string[] | undefined, staged: boolean): Promise<void> {
	const root = gitRoot(folder);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	if (staged) await checkFilters(root);
	await git(root, [...(staged ? ['add', '-A'] : ['reset', '-q']), '--', ...(paths ?? [])], 60_000);
}
