import fs from 'node:fs/promises';
import path from 'node:path';
import type { WorkspaceTreeEntry } from '../../shared/agent_types';
import { LITTER_FILES, LITTER_FOLDERS } from '../shared/litter';

export async function readWorkspaceTree(
	root: string,
	excluded: readonly string[] = [],
	directory = root,
	skipped: ReadonlySet<string> = new Set(excluded.map((folder) => folder.normalize()))
): Promise<WorkspaceTreeEntry[]> {
	const entries = await fs.readdir(directory, { withFileTypes: true });
	const result: WorkspaceTreeEntry[] = [];

	for (const entry of entries) {
		const absolutePath = path.join(directory, entry.name);
		if (
			LITTER_FILES.has(entry.name) ||
			entry.name.startsWith('._') ||
			(entry.isDirectory() && (LITTER_FOLDERS.has(entry.name) || skipped.has(absolutePath.normalize())))
		) {
			continue;
		}
		const relativePath = (path.relative(root, absolutePath) || entry.name).split(path.sep).join('/');
		if (entry.isDirectory()) {
			result.push({
				name: entry.name,
				path: relativePath,
				type: 'directory',
				children: await readWorkspaceTree(root, excluded, absolutePath, skipped).catch(() => []),
			});
			continue;
		}
		if (entry.isFile()) {
			const stats = await fs.stat(absolutePath).catch(() => null);
			if (!stats) continue;
			result.push({
				name: entry.name,
				path: relativePath,
				type: 'file',
				size: stats.size,
				createdAt: (stats.birthtimeMs > 0 ? stats.birthtime : stats.mtime).toISOString(),
				updatedAt: stats.mtime.toISOString(),
			});
		}
	}

	return result.sort((left, right) => {
		if (left.type !== right.type) return left.type === 'directory' ? -1 : 1;
		return left.name.localeCompare(right.name);
	});
}
