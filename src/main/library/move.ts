import { lstat, mkdir, realpath, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { currentWorkspace } from '../workspaces/current';
import { phrase } from '../phrase';

export async function moveLibraryEntries(
	relativePaths: string[],
	destinationFolder: string,
	root = currentWorkspace().library
): Promise<void> {
	if (relativePaths.length === 0) return;
	await mkdir(root, { recursive: true });
	const resolvedRoot = await realpath(root);
	if (path.isAbsolute(destinationFolder)) throw new Error('Invalid library destination.');
	const destination = path.resolve(resolvedRoot, destinationFolder);
	const destinationRelative = path.relative(resolvedRoot, destination);
	if (destinationRelative === '..' || destinationRelative.startsWith(`..${path.sep}`)) {
		throw new Error(phrase('libraryDestinationInside'));
	}
	if ((await realpath(destination)) !== destination || !(await stat(destination)).isDirectory()) {
		throw new Error(phrase('libraryDestinationMissing'));
	}

	const moves: { source: string; target: string; isDirectory: boolean }[] = [];
	const targetNames = new Set<string>();
	for (const relativePath of relativePaths) {
		if (!relativePath || path.isAbsolute(relativePath)) throw new Error('Invalid library source.');
		const source = path.resolve(resolvedRoot, relativePath);
		const sourceRelative = path.relative(resolvedRoot, source);
		if (!sourceRelative || sourceRelative === '..' || sourceRelative.startsWith(`..${path.sep}`)) {
			throw new Error(phrase('librarySourceInside'));
		}
		if ((await realpath(source)) !== source) throw new Error(phrase('librarySymlinkMove'));
		const metadata = await stat(source);
		if (!metadata.isFile() && !metadata.isDirectory()) {
			throw new Error(phrase('librarySourceKind'));
		}
		if (
			metadata.isDirectory() &&
			(destination === source || destination.startsWith(`${source}${path.sep}`))
		) {
			throw new Error(phrase('moveIntoSelf'));
		}
		const target = path.join(destination, path.basename(source));
		if (target === source) continue;
		const targetName = path.basename(target).toLocaleLowerCase();
		if (targetNames.has(targetName)) throw new Error(phrase('libraryDuplicateNames'));
		targetNames.add(targetName);
		try {
			await lstat(target);
			throw new Error(phrase('libraryNameTaken'));
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
		moves.push({ source, target, isDirectory: metadata.isDirectory() });
	}
	for (const move of moves) {
		if (
			moves.some(
				(other) =>
					other !== move &&
					move.source.startsWith(`${other.source}${path.sep}`) &&
					other.isDirectory
			)
		) {
			throw new Error(phrase('libraryTogether'));
		}
	}
	for (const move of moves) await rename(move.source, move.target);
}
