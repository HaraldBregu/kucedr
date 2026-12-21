import { realPath } from '../shared/real_path';
import { owners } from './owners';
import { backupPaths } from './paths';
import { getStorageSettings } from './store';

// The backed-up folders that keep a bare name another folder may share, with that name: nothing is deleted from them.
export function sharedRoots(): { path: string; prefix: string }[] {
	const roots = owners.get('roots') ?? {};
	return backupPaths(getStorageSettings()).flatMap((folder) => {
		const root = roots[realPath(folder)];
		return root?.shared ? [{ path: folder, prefix: root.prefix }] : [];
	});
}
