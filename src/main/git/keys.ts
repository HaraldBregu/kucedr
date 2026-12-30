import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gitEnv } from './env';

export interface GitKey {
	readonly key: string;
	// Set by the repository itself, not by the user.
	readonly own: boolean;
}

// The settings with a matching name that git uses in a folder.
export async function gitKeys(folder: string, pattern: string): Promise<GitKey[]> {
	const { stdout } = await promisify(execFile)('git', ['-C', folder, 'config', '--show-scope', '--name-only', '-z', '--get-regexp', pattern], {
		env: gitEnv(),
		timeout: 10_000,
		windowsHide: true,
	}).catch((error: { code?: unknown }) => {
		// 1 is git's answer for none.
		if (error.code === 1) return { stdout: '' };
		throw error;
	});
	const fields = stdout.split('\0');
	return fields.flatMap((scope, index) => (index % 2 || index + 1 >= fields.length ? [] : [{ key: fields[index + 1], own: scope === 'local' || scope === 'worktree' }]));
}
