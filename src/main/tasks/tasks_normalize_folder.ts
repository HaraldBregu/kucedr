import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { checkFolder } from '../bots/folder';
import { realPath } from '../shared/real_path';
import { phrase } from '../phrase';

// The folder a task works in, as a bot's is: an existing absolute folder that a workspace folder could be. Run in the task's workspace.
export function normalizeFolder(folder: unknown): string {
	if (typeof folder !== 'string' || !path.isAbsolute(folder) || !existsSync(folder) || !statSync(folder).isDirectory())
		throw new Error(phrase('taskFolderRule'));
	const real = realPath(folder);
	checkFolder(real, 'task');
	return real;
}
