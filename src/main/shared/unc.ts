import path from 'node:path';

export function isUncPath(value: string): boolean {
	return process.platform === 'win32' && /^[\\/]{2}/.test(path.win32.parse(value).root);
}
