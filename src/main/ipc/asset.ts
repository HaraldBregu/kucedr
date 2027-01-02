import fs from 'node:fs/promises';

import { workspaceFileType, type WorkspaceAsset } from '../../shared/workspace';
import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function readWorkspaceAsset(root: string, filePath: string): Promise<WorkspaceAsset> {
	const resolvedPath = await resolveWorkspaceFile(root, filePath);
	const stats = await fs.stat(resolvedPath);
	if (!stats.isFile()) throw new Error(phrase('notFile'));
	const fileType = workspaceFileType(resolvedPath);
	if (!fileType.mimeType || !['image', 'audio', 'video', 'pdf', 'docx', 'sheet'].includes(fileType.kind)) {
		throw new Error(phrase('assetUnsupported'));
	}
	return {
		mimeType: fileType.mimeType,
		data: new Uint8Array(await fs.readFile(resolvedPath)),
	};
}
