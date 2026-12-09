import { lstatSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { specialistsRoot } from './root';
import { stageSpecialist } from './stage';

export function installSpecialist(folder: string, hash: string, overwrite: boolean): string {
	const { specialist, root } = stageSpecialist(folder);
	const { name } = specialist.manifest;
	const target = path.join(specialistsRoot(), name);
	const aside = `${root}-old`;
	let moved = false;
	try {
		if (specialist.hash !== hash) throw new Error('This folder changed since it was shown. Review it again.');
		if (lstatSync(target, { throwIfNoEntry: false })) {
			if (!overwrite) throw new Error(`A specialist named ${name} is already installed.`);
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
