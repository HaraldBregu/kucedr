import fs from 'node:fs/promises';
import { shell } from 'electron';
import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function revealWorkspaceEntry(root: string, entryPath: string): Promise<void> {
	const resolvedPath = await resolveWorkspaceFile(root, entryPath);
	const stats = await fs.stat(resolvedPath);
	if (!stats.isFile() && !stats.isDirectory()) throw new Error(phrase('notFileOrFolder'));
	shell.showItemInFolder(resolvedPath);
}
