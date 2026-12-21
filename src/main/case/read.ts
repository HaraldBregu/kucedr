import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';

export function readCapture(file: string): Buffer {
	const descriptor = openSync(
		file,
		constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
	);
	try {
		if (!fstatSync(descriptor).isFile()) throw new Error('A capture is not a regular file.');
		return readFileSync(descriptor);
	} finally {
		closeSync(descriptor);
	}
}
