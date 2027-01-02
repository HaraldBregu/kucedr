import { existsSync } from 'node:fs';
import type { StorageOperation, StorageSyncSettings } from '../../shared/storage_types';
import { readWorkspaces } from '../workspaces/read';

export function backupPaths(settings: StorageSyncSettings, operation: StorageOperation = 'backup'): string[] {
	if (!settings.includeWorkspaces) return settings.paths;
	const folders = readWorkspaces()
		.map((record) => record.folder)
		.filter((folder) => operation === 'restore' || existsSync(folder));
	return [...new Set([...settings.paths, ...folders])];
}
