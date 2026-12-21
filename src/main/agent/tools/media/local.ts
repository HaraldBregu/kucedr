import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';

export function localFiles(value: unknown, key?: string): string[] {
	if (key === 'url' && typeof value === 'string' && !/^(https?|data):/i.test(value))
		return [resolveUserPath(value, currentWorkspace().files)];
	if (Array.isArray(value)) return value.flatMap((item) => localFiles(item));
	if (value && typeof value === 'object')
		return Object.entries(value).flatMap(([name, item]) => localFiles(item, name));
	return [];
}
