import { lstatSync } from 'node:fs';
import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from './permissions_path';

export function isRedirected(target: string, writable: readonly string[]): boolean {
	const fold = (value: string): string =>
		process.platform === 'darwin' || process.platform === 'win32' ? value.toLowerCase() : value;
	const roots = writable.map((root) => fold(realPath(root)));
	for (let current = path.resolve(target); path.dirname(current) !== current; current = path.dirname(current)) {
		if (!lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) continue;
		const where = fold(path.join(realPath(path.dirname(current)), path.basename(current)));
		if (roots.some((root) => isPathWithin(root, where))) return true;
	}
	return false;
}
