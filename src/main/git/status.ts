import type { GitRepository } from '../../shared/git';
import { git } from './run';

const FILES_MAX = 100;

export async function gitStatus(root: string): Promise<Pick<GitRepository, 'branch' | 'upstream' | 'changed' | 'files'> & { ahead?: number; behind?: number }> {
	const fields = (await git(root, ['status', '--porcelain=v2', '--branch', '--ignore-submodules=dirty', '-z'])).split('\0');
	const files: string[] = [];
	let branch: string | undefined;
	let upstream: string | undefined;
	let ahead: number | undefined;
	let behind: number | undefined;
	for (let index = 0; index < fields.length; index += 1) {
		const field = fields[index];
		if (field.startsWith('# branch.head ')) branch = field.slice(14);
		else if (field.startsWith('# branch.upstream ')) upstream = field.slice(18);
		else if (field.startsWith('# branch.ab ')) [ahead, behind] = field.slice(12).split(' ').map((count) => Math.abs(Number(count)));
		else if (field.startsWith('? ')) files.push(field.slice(2));
		else if (field.startsWith('1 ')) files.push(field.split(' ').slice(8).join(' '));
		else if (field.startsWith('u ')) files.push(field.split(' ').slice(10).join(' '));
		else if (field.startsWith('2 ')) {
			files.push(field.split(' ').slice(9).join(' '));
			// The name it had before follows.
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
	};
}
