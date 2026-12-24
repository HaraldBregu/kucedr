import fs from 'node:fs/promises';
import path from 'node:path';
import { walk } from './tasks_walk';

export async function prepare(source: string, dir: string, excluded: readonly string[] = []): Promise<string> {
	const work = path.join(dir, 'work');
	try {
		const files = await walk(source, excluded);
		await fs.mkdir(work, { recursive: true });
		for (const [relative, stats] of files) {
			const target = path.join(work, relative);
			await fs.mkdir(path.dirname(target), { recursive: true });
			await fs.copyFile(path.join(source, relative), target);
			await fs.utimes(target, stats.atime, stats.mtime);
		}
		await fs.writeFile(
			path.join(dir, 'manifest.json'),
			JSON.stringify(Object.fromEntries([...files].map(([name, stats]) => [name, [stats.size, stats.mtimeMs]])))
		);
	} catch (error) {
		await fs.rm(dir, { recursive: true, force: true });
		throw error;
	}
	return work;
}
