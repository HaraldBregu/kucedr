import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { realPath } from '../shared/real_path';
import { owners } from './owners';

// Each folder with its place in the bucket. A folder seen for the first time gets a place of its own, its name with a
// random id, so two folders of one name, here or on another computer, never share one. prune: this folder alone owns its place.
export function assignRoots(folders: readonly string[]): { path: string; prefix: string; prune: boolean }[] {
	const roots = { ...owners.get('roots') };
	const assigned = folders.map((folder) => {
		const key = realPath(folder);
		const root = (roots[key] ??= {
			prefix: `${path.basename(key)}~${randomBytes(4).toString('hex')}/`,
		});
		return { path: folder, prefix: root.prefix, prune: !root.shared };
	});
	if (new Set(assigned.map((root) => root.prefix)).size !== assigned.length)
		throw new Error('Selected storage folders must have different names to avoid overwriting each other.');
	owners.set('roots', roots);
	return assigned;
}
