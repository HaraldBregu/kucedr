import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function readText(file: string, limit: number): string {
	const stat = lstatSync(file, { throwIfNoEntry: false });
	if (!stat) throw new Error(`${path.basename(file)} is missing.`);
	if (!stat.isFile()) throw new Error(`${path.basename(file)} must be a plain file, not a link or folder.`);
	if (stat.size > limit) throw new Error(`${path.basename(file)} is larger than ${limit / 1024} KB.`);
	return readFileSync(file, 'utf8');
}
