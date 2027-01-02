import { mkdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { currentWorkspace } from '../workspaces/current';
import { phrase } from '../phrase';

export async function resolveLibraryFolder(
	relativePath: string,
	root = currentWorkspace().library
): Promise<string> {
	await mkdir(root, { recursive: true });
	const resolvedRoot = await realpath(root);
	if (path.isAbsolute(relativePath)) throw new Error('Invalid library folder path.');
	const candidate = path.resolve(resolvedRoot, relativePath || '.');
	const inside = path.relative(resolvedRoot, candidate);
	if (inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) {
		throw new Error(phrase('libraryFolderInside'));
	}
	const resolvedFolder = await realpath(candidate);
	if (resolvedFolder !== candidate || !(await stat(resolvedFolder)).isDirectory()) {
		throw new Error(phrase('libraryFolderMissing'));
	}
	return resolvedFolder;
}
