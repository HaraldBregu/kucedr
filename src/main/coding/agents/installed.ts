import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// The user's own copy of a coding agent's program. An app opened from Finder or the Dock gets a bare
// PATH, so the folders that installers, Homebrew, npm and nvm use are searched too, newest Node first.
export const installed = (name: string): string => {
	const home = homedir();
	const nvm = path.join(home, '.nvm', 'versions', 'node');
	const folders = [
		...(process.env.PATH ?? '').split(path.delimiter),
		path.join(home, '.local', 'bin'),
		path.join(home, '.claude', 'local'),
		'/opt/homebrew/bin',
		'/usr/local/bin',
		path.join(home, '.bun', 'bin'),
		path.join(home, '.volta', 'bin'),
		path.join(home, '.npm-global', 'bin'),
		...(existsSync(nvm)
			? readdirSync(nvm)
					.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
					.map((version) => path.join(nvm, version, 'bin'))
			: []),
	];
	const file = process.platform === 'win32' ? `${name}.exe` : name;
	const found = folders.filter(Boolean).map((folder) => path.join(folder, file)).find((candidate) => existsSync(candidate));
	if (!found) throw new Error(`The ${name} program is not installed. Install it, then try again.`);
	return found;
};
