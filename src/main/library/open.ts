import { mkdir } from 'node:fs/promises';
import { openFolder } from '../shared/open_folder';
import { currentWorkspace } from '../workspaces/current';

export async function openLibraryRoot(root = currentWorkspace().library): Promise<void> {
	await mkdir(root, { recursive: true });
	await openFolder(root);
}
