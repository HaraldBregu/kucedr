import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { shell } from 'electron';
import { realPath } from './real_path';

// macOS starts a folder that is an app instead of opening it, and a command can make one of a folder it works in, or put a program in its place: these are only shown.
export async function openFolder(folder: string): Promise<void> {
	const real = realPath(folder);
	const bundle = process.platform === 'darwin' && (/\.app$/i.test(real) || existsSync(path.join(real, 'Contents')));
	if (bundle || statSync(real, { throwIfNoEntry: false })?.isDirectory() === false) return shell.showItemInFolder(real);
	const error = await shell.openPath(folder);
	if (error) throw new Error(error);
}
