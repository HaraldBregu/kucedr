import fs from 'node:fs/promises';
import path from 'node:path';

export type TaskManifest = Record<string, [number, number]>;

export async function readManifest(dir: string): Promise<TaskManifest> {
	return JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8')) as TaskManifest;
}

export function unchanged(stats: { size: number; mtimeMs: number }, base: [number, number]): boolean {
	return stats.size === base[0] && Math.abs(stats.mtimeMs - base[1]) < 5;
}
