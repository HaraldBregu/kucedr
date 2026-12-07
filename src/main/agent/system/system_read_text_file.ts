import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import type { WorkspaceFile } from './system_types';
import { resolveWorkspacePath } from './system_resolve_workspace_path';

const MAX_BYTES = 64 * 1024;

// These files go into every system prompt, and sandboxed commands can write the workspace: a link
// would pull any file the user can read into the prompt, so links, non-files and oversized files
// are ignored.
export async function readTextFile(workspacePath: string, filePath: WorkspaceFile): Promise<string> {
	let handle;
	try {
		handle = await open(
			resolveWorkspacePath(workspacePath, filePath),
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
		);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === 'ENOENT' || code === 'ELOOP' || code === 'EMLINK') return '';
		throw error;
	}
	try {
		const stat = await handle.stat();
		if (!stat.isFile() || stat.size > MAX_BYTES) return '';
		const buffer = Buffer.alloc(MAX_BYTES + 1);
		const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
		return bytesRead > MAX_BYTES ? '' : buffer.toString('utf8', 0, bytesRead);
	} finally {
		await handle.close();
	}
}
