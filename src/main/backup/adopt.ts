import path from 'node:path';
import { owners } from './owners';

// The user says no other folder or computer backs up under this folder's bare name, so files deleted here may be deleted there.
export function adoptRoot(folder: string): void {
	const roots = { ...owners.get('roots') };
	const key = path.resolve(folder);
	const root = roots[key];
	if (!root) throw new Error('That folder is not backed up.');
	roots[key] = { prefix: root.prefix };
	owners.set('roots', roots);
}
