import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gitEnv } from './env';

// The filters the repository itself defines, as filter.<name>; the user's own, such as Git LFS, are not among them.
export async function repositoryFilters(folder: string): Promise<string[]> {
	const { stdout } = await promisify(execFile)('git', ['-C', folder, 'config', '--show-scope', '--name-only', '-z', '--get-regexp', '^filter\\.'], {
		env: gitEnv(),
		timeout: 10_000,
		windowsHide: true,
	}).catch((error: { code?: unknown }) => {
		// 1 is git's answer for none.
		if (error.code === 1) return { stdout: '' };
		throw error;
	});
	const fields = stdout.split('\0');
	const filters = new Set<string>();
	for (let index = 0; index + 1 < fields.length; index += 2)
		if (fields[index] === 'local' || fields[index] === 'worktree') filters.add(fields[index + 1].slice(0, fields[index + 1].lastIndexOf('.')));
	return [...filters];
}
