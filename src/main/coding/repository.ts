import { existsSync } from 'node:fs';
import path from 'node:path';

export function repository(folder: string): string | undefined {
	for (let current = folder; ; current = path.dirname(current)) {
		if (existsSync(path.join(current, '.git'))) return current;
		if (path.dirname(current) === current) return undefined;
	}
}
