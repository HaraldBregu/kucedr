import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Persona } from '../../shared/personas';
import { extraEntries, INSTRUCTIONS, MANIFEST } from './extra';
import { parseManifest } from './manifest';
import { readPersona } from './read';
import { personasRoot } from './root';
import { readText } from './text';
import { checkUntrusted } from './untrusted';

export interface Staged {
	readonly persona: Persona;
	readonly root: string;
}

export function stagePersona(folder: string): Staged {
	const extra = extraEntries(folder);
	if (extra.length > 0)
		throw new Error(`A persona folder holds only ${MANIFEST} and ${INSTRUCTIONS}. Found: ${extra.slice(0, 5).join(', ')}.`);
	const source = readText(path.join(folder, MANIFEST), 64 * 1024);
	const { name, instructions } = parseManifest(source);
	const text = instructions ? readText(path.join(folder, INSTRUCTIONS), 32 * 1024) : undefined;
	mkdirSync(personasRoot(), { recursive: true, mode: 0o700 });
	const root = mkdtempSync(path.join(personasRoot(), '.import-'));
	try {
		mkdirSync(path.join(root, name));
		writeFileSync(path.join(root, name, MANIFEST), source);
		if (text !== undefined) writeFileSync(path.join(root, name, INSTRUCTIONS), text);
		const persona = readPersona(name, root);
		checkUntrusted(persona);
		return { persona, root };
	} catch (error) {
		rmSync(root, { recursive: true, force: true });
		throw error;
	}
}
