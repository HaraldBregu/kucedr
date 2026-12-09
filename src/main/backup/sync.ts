import { closeSync, fsyncSync, lstatSync, openSync } from 'node:fs';

export function sync(target: string): void {
	const stats = lstatSync(target);
	const windows = process.platform === 'win32';
	if (stats.isSymbolicLink() || (windows && (stats.isDirectory() || !(stats.mode & 0o200)))) return;
	const descriptor = openSync(target, windows ? 'r+' : 'r');
	try {
		fsyncSync(descriptor);
	} finally {
		closeSync(descriptor);
	}
}
