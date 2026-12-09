import { closeSync, fsyncSync, lstatSync, openSync } from 'node:fs';

export function sync(target: string): void {
	const stats = lstatSync(target);
	const windows = process.platform === 'win32';
	if (windows ? !stats.isFile() || !(stats.mode & 0o200) : !stats.isFile() && !stats.isDirectory()) return;
	const descriptor = openSync(target, windows ? 'r+' : 'r');
	try {
		fsyncSync(descriptor);
	} finally {
		closeSync(descriptor);
	}
}
