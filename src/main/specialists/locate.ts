import { lstatSync } from 'node:fs';
import path from 'node:path';
import { pluginDirs } from '../plugins/plugins_dirs';
import { specialistsRoot } from './root';

/** The folder that holds the specialist `name`: the user's own first, then the enabled plugins' `specialists/`. */
export function locateSpecialist(name: string): string {
	const roots = [specialistsRoot(), ...pluginDirs('specialists').map((entry) => entry.directory)];
	return (
		roots.find((root) => lstatSync(path.join(root, name), { throwIfNoEntry: false })?.isDirectory()) ??
		specialistsRoot()
	);
}
