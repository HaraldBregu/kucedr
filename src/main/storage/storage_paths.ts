import path from 'node:path';
import { realPath } from '../shared/real_path';
import { STORAGE_MAX_FOLDERS } from '../../shared/storage_types';
import { isProtectedStoragePath } from './storage_protected';
import { phrase } from '../phrase';

export function normalizeStoragePaths(value: unknown, limit = STORAGE_MAX_FOLDERS): string[] {
	if (!Array.isArray(value) || value.length > 4096) throw new Error('Invalid storage folders.');
	const normalized = value.map((entry) => {
		if (typeof entry !== 'string' || !path.isAbsolute(entry) || entry.length > 4096) {
			throw new Error(phrase('storageAbsolute'));
		}
		const resolved = realPath(entry);
		if (resolved === path.parse(resolved).root) {
			throw new Error(phrase('storageRoot'));
		}
		if (isProtectedStoragePath(resolved)) {
			throw new Error(phrase('storageSensitive'));
		}
		return resolved;
	});
	const folders = [...new Set(normalized)];
	if (folders.length > limit) throw new Error(phrase('storageLimit', { limit }));
	return folders;
}
