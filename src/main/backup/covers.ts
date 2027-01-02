import { existsSync, lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { same } from './same';

export function covers(whole: string, part: string): boolean {
	if (!existsSync(part)) return true;
	if (!lstatSync(part).isDirectory()) return same(whole, part);
	return readdirSync(part).every((name) => covers(path.join(whole, name), path.join(part, name)));
}
