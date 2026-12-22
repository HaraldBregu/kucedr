import fs from 'node:fs/promises';
import path from 'node:path';
import { realPath } from '../../shared/real_path';

export async function makeParents(roots: readonly string[]): Promise<void> {
	if (process.platform === 'win32') return;
	await Promise.all(
		roots
			.filter((root) => realPath(root) === root)
			.map((root) =>
				fs.mkdir(process.platform === 'linux' ? root : path.dirname(root), { recursive: true }).catch(() => undefined)
			)
	);
}
