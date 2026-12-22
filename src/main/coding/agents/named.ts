import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function named(cwd: string, input: string): string {
	const text = input.replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ').replace(/^@/, '');
	if (text.startsWith('file://'))
		try {
			return fileURLToPath(text);
		} catch {
			return path.resolve(cwd, text);
		}
	const native = process.platform === 'win32' ? text.replace(/^\/(?:cygdrive\/|mnt\/)?([a-z])(?=\/|$)/i, '$1:/') : text;
	return path.resolve(cwd, native.replace(/^~(?=$|[\\/])/, homedir()));
}
