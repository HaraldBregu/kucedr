import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import path from 'node:path';
import type { Persona } from '../../shared/personas';
import { extraEntries, INSTRUCTIONS, MANIFEST } from './extra';
import { parseManifest } from './manifest';
import { locatePersona } from './locate';
import { readText } from './text';

export function readPersona(name: string, root = locatePersona(name)): Persona {
	if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name))
		throw new Error('A persona folder name uses lowercase letters, digits and hyphens.');
	const folder = path.join(root, name);
	if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
		throw new Error('The persona folder is missing.');
	const extra = extraEntries(folder);
	if (extra.length > 0)
		throw new Error(
			`A persona folder holds only ${MANIFEST} and ${INSTRUCTIONS}. Found: ${extra.slice(0, 5).join(', ')}.`
		);
	const source = readText(path.join(folder, MANIFEST), 64 * 1024);
	const manifest = parseManifest(source);
	if (manifest.name !== name) throw new Error('The manifest name must match the folder name.');
	const instructions = manifest.instructions
		? readText(path.join(folder, INSTRUCTIONS), 32 * 1024).trim()
		: '';
	return {
		manifest,
		instructions,
		hash: createHash('sha256').update(source).update('\0').update(instructions).digest('hex'),
	};
}
