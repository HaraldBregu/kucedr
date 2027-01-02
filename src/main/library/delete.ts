import { realpath, rm, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { currentWorkspace } from '../workspaces/current';
import { phrase } from '../phrase';

export async function deleteLibraryEntry(
	relativePath: string,
	root = currentWorkspace().library
): Promise<void> {
	const resolvedRoot = await realpath(root);
	const candidate = path.resolve(resolvedRoot, relativePath);
	const lexicalRelative = path.relative(resolvedRoot, candidate);
	if (
		path.isAbsolute(relativePath) ||
		!lexicalRelative ||
		lexicalRelative === '..' ||
		lexicalRelative.startsWith(`..${path.sep}`) ||
		path.isAbsolute(lexicalRelative)
	) {
		throw new Error(phrase('libraryPathInside'));
	}

	const resolvedEntry = await realpath(candidate);
	if (resolvedEntry !== candidate) throw new Error(phrase('librarySymlinkDelete'));
	const metadata = await stat(resolvedEntry);
	if (metadata.isDirectory()) await rm(resolvedEntry, { recursive: true });
	else if (metadata.isFile()) await unlink(resolvedEntry);
	else throw new Error(phrase('libraryNotFileOrFolder'));
}
