import fs from 'node:fs/promises';
import path from 'node:path';
import type { Stats } from 'node:fs';
import { phrase } from '../phrase';
import { realPath } from '../shared/real_path';

const SKIPPED = new Set(['.git', 'node_modules']);
const MAX_FILES = 5000;
const MAX_BYTES = 200 * 1024 * 1024;

export async function walk(root: string, excluded: readonly string[] = []): Promise<Map<string, Stats>> {
	const files = new Map<string, Stats>();
	const start = realPath(root);
	const left = new Set(excluded.map((folder) => realPath(folder).normalize()));
	let bytes = 0;
	const visit = async (directory: string): Promise<void> => {
		for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
			if (SKIPPED.has(entry.name) || entry.isSymbolicLink()) continue;
			const full = path.join(directory, entry.name);
			if (left.has(full.normalize())) continue;
			if (entry.isDirectory()) await visit(full);
			else if (entry.isFile()) {
				const stats = await fs.stat(full);
				bytes += stats.size;
				if (files.size >= MAX_FILES || bytes > MAX_BYTES) {
					throw new Error(phrase('taskFolderLarge'));
				}
				files.set(path.relative(start, full), stats);
			}
		}
	};
	await visit(start);
	return files;
}
