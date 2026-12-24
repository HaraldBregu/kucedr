import fs from 'node:fs/promises';
import path from 'node:path';

import { resolveWorkspaceFile } from './workspace';
import { workspaceEntryName } from './workspace_name';
import { phrase } from '../phrase';

export async function renameWorkspaceEntry(
	root: string,
	sourcePath: string,
	name: string
): Promise<string> {
	const resolvedRoot = await fs.realpath(root);
	const resolvedSource = await resolveWorkspaceFile(root, sourcePath);
	if (path.resolve(resolvedRoot, sourcePath) !== resolvedSource) {
		throw new Error(phrase('symlinkRename'));
	}
	if (resolvedSource === resolvedRoot) throw new Error(phrase('rootRename'));

	const sourceStats = await fs.stat(resolvedSource);
	if (!sourceStats.isFile() && !sourceStats.isDirectory()) {
		throw new Error(phrase('notFileOrFolder'));
	}

	const normalizedName = workspaceEntryName(name);
	const targetPath = path.join(path.dirname(resolvedSource), normalizedName);
	if (targetPath === resolvedSource) {
		return path.relative(resolvedRoot, resolvedSource).split(path.sep).join('/');
	}

	try {
		await fs.lstat(targetPath);
		if ((await fs.realpath(targetPath)) !== resolvedSource) {
			throw new Error(phrase('itemExists', { destination: normalizedName }));
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}

	await fs.rename(resolvedSource, targetPath);
	return path.relative(resolvedRoot, targetPath).split(path.sep).join('/');
}
