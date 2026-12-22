import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** The folders that installers, Homebrew, npm and nvm put programs in, newest Node first. */
export function programFolders(): string[] {
	const home = homedir();
	const nvm = path.join(home, '.nvm', 'versions', 'node');
	return [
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
}
