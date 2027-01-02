import fs from 'node:fs/promises';
import path from 'node:path';

import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function deleteWorkspaceDirectory(root: string, directoryPath: string): Promise<void> {
	const resolvedRoot = await fs.realpath(root);
	const resolvedPath = await resolveWorkspaceFile(root, directoryPath);
	if (path.resolve(resolvedRoot, directoryPath) !== resolvedPath) {
		throw new Error(phrase('symlinkDelete'));
	}
	if (resolvedPath === resolvedRoot) throw new Error(phrase('rootDelete'));
	const stats = await fs.stat(resolvedPath);
	if (!stats.isDirectory()) throw new Error(phrase('notFolder'));
	await fs.rm(resolvedPath, { recursive: true });
}
