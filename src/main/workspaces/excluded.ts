import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { isPathWithin } from '../agent/permissions/permissions_path';
import { realPath } from '../shared/real_path';
import { readWorkspaces } from './read';

export function excludedFolders(id: string): string[] {
	if (id === DEFAULT_WORKSPACE) return [];
	const record = readWorkspaces().find((entry) => entry.id === id);
	if (!record?.excluded) return [];
	const root = realPath(record.folder);
	return record.excluded.map((folder) => {
		const stored = path.resolve(record.folder, folder);
		const real = realPath(stored);
		// As the disk spells it now, for the places that compare names as they are.
		return isPathWithin(root, real) ? path.join(record.folder, path.relative(root, real)) : stored;
	});
}
