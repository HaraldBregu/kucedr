import { readdirSync } from 'node:fs';
import path from 'node:path';
import { sync } from './sync';

export function flush(folder: string): void {
	for (const entry of readdirSync(folder, { withFileTypes: true })) {
		const target = path.join(folder, entry.name);
		if (entry.isDirectory()) flush(target);
		else sync(target);
	}
	sync(folder);
}
