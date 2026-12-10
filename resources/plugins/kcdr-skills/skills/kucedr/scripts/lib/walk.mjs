import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const SKIPPED = new Set(['.git', 'node_modules', 'dist', 'out', 'build', 'coverage', '.next', '.cache', '.venv', '__pycache__']);

// Every file under a folder with its size and last change. Dependency, build and cache folders are
// skipped, and so is a folder that cannot be read.
export function* walk(root, folder = '') {
	let entries = [];
	try {
		entries = readdirSync(path.join(root, folder), { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		const relative = path.join(folder, entry.name);
		if (entry.isDirectory()) {
			if (!SKIPPED.has(entry.name)) yield* walk(root, relative);
		} else if (entry.isFile()) {
			const { size, mtimeMs } = statSync(path.join(root, relative));
			yield { path: relative, size, mtimeMs };
		}
	}
}
