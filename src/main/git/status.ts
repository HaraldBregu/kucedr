import type { GitFile, GitRepository } from '../../shared/git';
import { git } from './run';

const FILES_MAX = 100;

export async function gitStatus(root: string): Promise<Pick<GitRepository, 'branch' | 'upstream' | 'changed' | 'files' | 'staged' | 'unstaged'> & { ahead?: number; behind?: number }> {
	const fields = (await git(root, ['status', '--porcelain=v2', '--branch', '--ignore-submodules=dirty', '-z'])).split('\0');
	const files: GitFile[] = [];
	const add = (field: string, words: number, from?: string): void => {
		const [index, folder] = field.slice(2);
		files.push({ path: field.split(' ').slice(words).join(' '), ...(from ? { from } : {}), staged: index !== '.' && (folder === '.' || 'partly') });
	};
	let branch: string | undefined;
	let upstream: string | undefined;
	let ahead: number | undefined;
	let behind: number | undefined;
	for (let index = 0; index < fields.length; index += 1) {
		const field = fields[index];
		if (field.startsWith('# branch.head ')) branch = field.slice(14);
		else if (field.startsWith('# branch.upstream ')) upstream = field.slice(18);
		else if (field.startsWith('# branch.ab ')) [ahead, behind] = field.slice(12).split(' ').map((count) => Math.abs(Number(count)));
		else if (field.startsWith('? ')) files.push({ path: field.slice(2), staged: false });
		else if (field.startsWith('1 ')) add(field, 8);
		else if (field.startsWith('u ')) files.push({ path: field.split(' ').slice(10).join(' '), staged: false });
		else if (field.startsWith('2 ')) {
			// The name it had before follows.
			add(field, 9, fields[index + 1]);
			index += 1;
		}
	}
	return {
		...(branch && branch !== '(detached)' ? { branch } : {}),
		...(upstream ? { upstream } : {}),
		ahead,
		behind,
		changed: files.length,
		files: files.slice(0, FILES_MAX),
		staged: files.filter((file) => file.staged).length,
		unstaged: files.filter((file) => file.staged !== true).length,
	};
}
