import { readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LIBRARY = ['Caches', 'Developer', 'Python', 'pnpm'];

export function toolFolders(): string[] {
	const home = os.homedir();
	let names: string[] = [];
	try {
		names = readdirSync(home).filter((name) => name.startsWith('.') && name !== '.Trash');
	} catch {
		// ponytail: an unreadable home leaves commands only the system folders.
	}
	return [
		...names.map((name) => path.join(home, name)),
		...(process.platform === 'darwin' ? LIBRARY.map((name) => path.join(home, 'Library', name)) : []),
	];
}
