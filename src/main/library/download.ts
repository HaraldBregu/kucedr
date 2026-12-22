import { copyFile, lstat, mkdir, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { dialog, type BrowserWindow } from 'electron';
import { currentWorkspace } from '../workspaces/current';

export async function downloadLibraryFiles(
	window: BrowserWindow,
	relativePaths: string[],
	root = currentWorkspace().library
): Promise<boolean> {
	if (relativePaths.length === 0) return false;
	const resolvedRoot = await realpath(root);
	const files = await Promise.all(
		relativePaths.map(async (relativePath) => {
			const candidate = path.resolve(resolvedRoot, relativePath);
			const inside = path.relative(resolvedRoot, candidate);
			if (
				!inside ||
				inside === '..' ||
				inside.startsWith(`..${path.sep}`) ||
				path.isAbsolute(inside)
			) {
				throw new Error('Library file path must stay inside the library.');
			}
			const source = await realpath(candidate);
			if (source !== candidate || !(await stat(source)).isFile()) {
				throw new Error('Library path is not a regular file.');
			}
			return { source, relativePath: inside };
		})
	);
	if (files.length === 1) {
		const result = await dialog.showSaveDialog(window, {
			defaultPath: path.basename(files[0].source),
			properties: ['showOverwriteConfirmation'],
		});
		if (result.canceled || !result.filePath) return false;
		await copyFile(files[0].source, result.filePath);
		return true;
	}
	const result = await dialog.showOpenDialog(window, {
		properties: ['openDirectory', 'createDirectory'],
	});
	const folder = result.filePaths[0];
	if (result.canceled || !folder) return false;
	const copies = files.map((file) => ({
		source: file.source,
		destination: path.join(folder, file.relativePath),
	}));
	for (const { destination } of copies) {
		const existing = await lstat(destination).catch((error: NodeJS.ErrnoException) => {
			if (error.code !== 'ENOENT') throw error;
			return undefined;
		});
		if (existing) throw new Error('The chosen folder already has a file with the same name.');
	}
	for (const { source, destination } of copies) {
		await mkdir(path.dirname(destination), { recursive: true });
		await copyFile(source, destination, constants.COPYFILE_EXCL);
	}
	return true;
}
