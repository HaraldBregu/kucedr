import path from 'node:path';

// A native program inside the packaged app's asar archive cannot run; asarUnpack keeps a copy beside it.
export const unpacked = (file: string): string =>
	file.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
