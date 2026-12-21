import { realPath } from '../shared/real_path';
import { storagePrefix } from '../storage/storage_prefix';
import { owners } from './owners';
import { backupPaths } from './paths';
import { getStorageSettings } from './store';

// Run once, at the first start that knows about owners and before a folder can be added: the folders already backed up
// keep the bare name they were stored under, and are marked as possibly shared.
export function keepLegacyRoots(): void {
	if (owners.has('roots')) return;
	owners.set(
		'roots',
		Object.fromEntries(
			backupPaths(getStorageSettings())
				.map(realPath)
				.map((folder) => [folder, { prefix: storagePrefix(folder), shared: true }])
		)
	);
}
