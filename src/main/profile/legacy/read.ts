import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { unseal } from '../../vault/unseal';

export function readLegacy(file: string): string | undefined {
	let descriptor: number;
	try {
		descriptor = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === 'ENOENT' || code === 'ELOOP' || code === 'EMLINK') return undefined;
		throw error;
	}
	try {
		return fstatSync(descriptor).isFile() ? unseal(readFileSync(descriptor)).toString('utf8') : undefined;
	} finally {
		closeSync(descriptor);
	}
}
