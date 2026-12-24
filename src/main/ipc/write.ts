import fs from 'node:fs/promises';

import { workspaceFileType, type WorkspaceFileKind } from '../../shared/workspace';
import { atomicWrite } from '../shared/atomic_write';
import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

const editableKinds = new Set<WorkspaceFileKind>([
	'markdown',
	'mermaid',
	'excalidraw',
	'tldraw',
	'text',
]);

export async function writeWorkspaceFile(
	root: string,
	filePath: string,
	content: string
): Promise<void> {
	const resolvedPath = await resolveWorkspaceFile(root, filePath);
	const stats = await fs.stat(resolvedPath);
	if (!stats.isFile()) throw new Error(phrase('notFile'));
	if (!editableKinds.has(workspaceFileType(resolvedPath).kind)) {
		throw new Error(phrase('typeNotEditable'));
	}
	await atomicWrite(resolvedPath, content, undefined, stats.mode & 0o7777);
}
