import { realPath } from '../shared/real_path';
import { owners } from './owners';
import { phrase } from '../phrase';

// The user says no other folder or computer backs up under this folder's bare name, so files deleted here may be deleted there.
export function adoptRoot(folder: string): void {
	const roots = { ...owners.get('roots') };
	const key = realPath(folder);
	const root = roots[key];
	if (!root) throw new Error(phrase('backupNotSelected'));
	roots[key] = { prefix: root.prefix };
	owners.set('roots', roots);
}
