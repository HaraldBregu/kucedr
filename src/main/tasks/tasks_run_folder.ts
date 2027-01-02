import { existsSync } from 'node:fs';
import { checkFolder } from '../bots/folder';
import { phrase } from '../phrase';

// The task's folder checked again at each run: it can be gone, and a workspace made or moved after the task was saved can overlap it.
export function runFolder(folder: string): string {
	if (!existsSync(folder)) throw new Error(phrase('taskFolderMissing', { folder }));
	checkFolder(folder, 'task');
	return folder;
}
