import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

// What stays closed in the git folder a worktree shares with its repository: the files that decide what git runs and where it looks.
export function sharedGitWrites(folder: string): string[] {
	const names = ['config.worktree', 'commondir', 'gitdir'];
	const own = ['hooks', 'config', 'config.worktree'].map((name) => path.join(folder, name));
	const trees = path.join(folder, 'worktrees');
	if (process.platform === 'darwin') return [...own, ...names.map((name) => path.join(trees, '*', name))];
	return [...own, ...(existsSync(trees) ? readdirSync(trees) : []).flatMap((tree) => names.map((name) => path.join(trees, tree, name)))].filter((target) => existsSync(target));
}
