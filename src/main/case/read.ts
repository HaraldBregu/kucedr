import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { phrase } from '../phrase';

export function readCapture(file: string): Buffer {
	const descriptor = openSync(
		file,
		constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
	);
	try {
		if (!fstatSync(descriptor).isFile()) throw new Error(phrase('captureNotFile'));
		return readFileSync(descriptor);
	} finally {
		closeSync(descriptor);
	}
}
