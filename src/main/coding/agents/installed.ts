import { existsSync } from 'node:fs';
import path from 'node:path';
import { programFolders } from '../../shared/program_folders';
import { phrase } from '../../phrase';

// The user's own copy of a coding agent's program. An app opened from Finder or the Dock gets a bare
// PATH, so the folders that installers, Homebrew, npm and nvm use are searched too, newest Node first. searched: the PATH it
// will run with, when that is not this process's own.
export const installed = (name: string, searched = process.env.PATH ?? ''): string => {
	const folders = [...searched.split(path.delimiter), ...programFolders()];
	const file = process.platform === 'win32' ? `${name}.exe` : name;
	const found = folders.filter(Boolean).map((folder) => path.join(folder, file)).find((candidate) => existsSync(candidate));
	if (!found) throw new Error(process.platform === 'win32' ? phrase('agentNotExe', { file }) : phrase('agentNotInstalled', { name }));
	return found;
};
