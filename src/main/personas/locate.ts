import { lstatSync } from 'node:fs';
import path from 'node:path';
import { pluginDirs } from '../plugins/plugins_dirs';
import { personasRoot } from './root';

/** The folder that holds the persona `name`: the user's own first, then the enabled plugins' `personas/`. */
export function locatePersona(name: string): string {
	const roots = [personasRoot(), ...pluginDirs('personas').map((entry) => entry.directory)];
	return (
		roots.find((root) => lstatSync(path.join(root, name), { throwIfNoEntry: false })?.isDirectory()) ??
		personasRoot()
	);
}
