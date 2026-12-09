import { createHash } from 'node:crypto';
import { lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Specialist } from '../../shared/specialists';
import { parseManifest } from './manifest';
import { specialistsRoot } from './root';
import { readText } from './text';

const MANIFEST = 'specialist.json';
const INSTRUCTIONS = 'instructions.md';

export function readSpecialist(name: string, root = specialistsRoot()): Specialist {
	if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name))
		throw new Error('A specialist folder name uses lowercase letters, digits and hyphens.');
	const folder = path.join(root, name);
	if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
		throw new Error('The specialist folder is missing.');
	const extra = readdirSync(folder).filter(
		(entry) => !entry.startsWith('.') && entry !== MANIFEST && entry !== INSTRUCTIONS
	);
	if (extra.length > 0)
		throw new Error(
			`A specialist folder holds only ${MANIFEST} and ${INSTRUCTIONS}. Found: ${extra.slice(0, 5).join(', ')}.`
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
