import { existsSync } from 'node:fs';
import path from 'node:path';
import { git } from './run';

export interface Tree {
	readonly folder: string;
	readonly branch?: string;
}

// The checkouts of a repository. main: its first one, which the others are linked to.
export async function gitTrees(root: string): Promise<{ readonly main: string; readonly trees: readonly Tree[] }> {
	const entries = (await git(root, ['worktree', 'list', '--porcelain'])).split(/\r?\n\r?\n/).filter(Boolean).map((entry) => entry.split(/\r?\n/));
	const folder = (lines: readonly string[]): string => path.resolve(lines[0].slice('worktree '.length));
	return {
		main: folder(entries[0]),
		trees: entries
			.filter((lines) => !lines.includes('bare') && existsSync(folder(lines)))
			.map((lines) => {
				const branch = lines.find((line) => line.startsWith('branch refs/heads/'))?.slice('branch refs/heads/'.length);
				return { folder: folder(lines), ...(branch ? { branch } : {}) };
			}),
	};
}
