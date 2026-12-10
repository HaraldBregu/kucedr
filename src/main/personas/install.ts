import { lstatSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { personasRoot } from './root';
import { stagePersona } from './stage';

export function installPersona(folder: string, hash: string, overwrite: boolean): string {
	const { persona, root } = stagePersona(folder);
	const { name } = persona.manifest;
	const target = path.join(personasRoot(), name);
	const aside = `${root}-old`;
	let moved = false;
	try {
		if (persona.hash !== hash) throw new Error('This folder changed since it was shown. Review it again.');
		if (lstatSync(target, { throwIfNoEntry: false })) {
			if (!overwrite) throw new Error(`A persona named ${name} is already installed.`);
			renameSync(target, aside);
			moved = true;
		}
		renameSync(path.join(root, name), target);
		if (moved) rmSync(aside, { recursive: true, force: true });
		return name;
	} catch (error) {
		if (moved && !lstatSync(target, { throwIfNoEntry: false })) renameSync(aside, target);
		throw error;
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}
