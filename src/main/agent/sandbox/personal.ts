import os from 'node:os';
import path from 'node:path';

export function personalFolders(): string[] {
	const home = os.homedir();
	const folders =
		process.platform === 'darwin'
			? [home, '/Volumes']
			: process.platform === 'linux'
				? [home, path.join(home, '.local', 'share', 'Trash'), '/media', '/mnt', '/run/media']
				: [];
	return folders.filter((folder) => path.dirname(folder) !== folder);
}
