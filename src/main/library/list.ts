import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { LibraryFile } from '../../shared/library_types';
import { LITTER_FILES } from '../shared/litter';
import { currentWorkspace } from '../workspaces/current';

export async function listLibraryFiles(root = currentWorkspace().library): Promise<LibraryFile[]> {
	await mkdir(root, { recursive: true });
	const directories = [root];
	const files: LibraryFile[] = [];

	while (directories.length > 0) {
		const directory = directories.pop();
		if (!directory) continue;

		for (const entry of await readdir(directory, { withFileTypes: true })) {
			if (LITTER_FILES.has(entry.name) || entry.name.startsWith('._')) continue;
			const absolutePath = path.join(directory, entry.name);
			if (entry.isDirectory()) {
				const metadata = await stat(absolutePath);
				files.push({
					kind: 'folder',
					name: entry.name,
					path: absolutePath,
					relativePath: path.relative(root, absolutePath),
					size: 0,
					modifiedAt: metadata.mtime.toISOString(),
				});
				directories.push(absolutePath);
				continue;
			}
			if (!entry.isFile()) continue;

			const metadata = await stat(absolutePath);
			files.push({
				name: entry.name,
				path: absolutePath,
				relativePath: path.relative(root, absolutePath),
				size: metadata.size,
				modifiedAt: metadata.mtime.toISOString(),
			});
		}
	}

	return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}
