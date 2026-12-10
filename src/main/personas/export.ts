import { copyFileSync, lstatSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { INSTRUCTIONS, MANIFEST } from './extra';
import { readPersona } from './read';
import { locatePersona } from './locate';

export function exportPersona(name: string, destination: string): void {
	const { manifest } = readPersona(name);
	if (lstatSync(destination, { throwIfNoEntry: false }))
		throw new Error('Choose a new folder name; that one already exists.');
	const from = path.join(locatePersona(name), name);
	mkdirSync(destination, { mode: 0o755 });
	copyFileSync(path.join(from, MANIFEST), path.join(destination, MANIFEST));
	if (manifest.instructions) copyFileSync(path.join(from, INSTRUCTIONS), path.join(destination, INSTRUCTIONS));
}
