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
	const handle = await fs.open(resolvedPath);
	const { buffer } = await handle.read(Buffer.alloc(3), 0, 3, 0).finally(() => handle.close());
	const mark = buffer.equals(Buffer.from('\ufeff')) ? '\ufeff' : '';
	await atomicWrite(resolvedPath, `${mark}${content}`, undefined, stats.mode & 0o7777, stats);
}
