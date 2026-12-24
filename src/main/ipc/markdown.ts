import fs from 'node:fs/promises';

import { workspaceFileType } from '../../shared/workspace';
import { atomicWrite } from '../shared/atomic_write';
import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function writeWorkspaceMarkdown(
	root: string,
	filePath: string,
	content: string
): Promise<void> {
	const resolvedPath = await resolveWorkspaceFile(root, filePath);
	const stats = await fs.stat(resolvedPath);
	if (!stats.isFile()) throw new Error(phrase('notFile'));
	if (workspaceFileType(resolvedPath).kind !== 'markdown') {
		throw new Error(phrase('markdownOnly'));
	}
	await atomicWrite(resolvedPath, content);
}
