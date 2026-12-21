import { readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LIBRARY = ['Caches', 'Developer', 'Python', 'pnpm', 'Java', 'Android'];

export function toolFolders(): string[] {
	const home = os.homedir();
	return [
		...readdirSync(home)
			.filter((name) => name.startsWith('.') && name !== '.Trash')
			.map((name) => path.join(home, name)),
		...(process.platform === 'darwin' ? LIBRARY.map((name) => path.join(home, 'Library', name)) : []),
	];
}
