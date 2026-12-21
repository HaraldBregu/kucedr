import path from 'node:path';
import { realPath } from '../shared/real_path';
import { STORAGE_MAX_FOLDERS } from '../../shared/storage_types';
import { isProtectedStoragePath } from './storage_protected';

export function normalizeStoragePaths(value: unknown, limit = STORAGE_MAX_FOLDERS): string[] {
	if (!Array.isArray(value) || value.length > 4096) throw new Error('Invalid storage folders.');
	const normalized = value.map((entry) => {
		if (typeof entry !== 'string' || !path.isAbsolute(entry) || entry.length > 4096) {
			throw new Error('Storage folders must use absolute paths.');
		}
		const resolved = realPath(entry);
		if (resolved === path.parse(resolved).root) {
			throw new Error('A filesystem root cannot be synchronized.');
		}
		if (isProtectedStoragePath(resolved)) {
			throw new Error('Sensitive application data cannot be included in cloud backup.');
		}
		return resolved;
	});
	const folders = [...new Set(normalized)];
	if (folders.length > limit) throw new Error(`Select at most ${limit} folders to back up.`);
	return folders;
}
