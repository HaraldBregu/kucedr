import { readdirSync } from 'node:fs';
import path from 'node:path';
import { isPathWithin } from '../permissions/permissions_path';

export function around(root: string, writable: readonly string[]): string[] {
	const inside = writable.filter((folder) => folder !== root && isPathWithin(root, folder));
	if (inside.length === 0) return [root];
	let names: string[] = [];
	try {
		names = readdirSync(root);
	} catch {
		return [root];
	}
	return names.flatMap((name) => {
		const child = path.join(root, name);
		if (inside.includes(child)) return [];
		return inside.some((folder) => isPathWithin(child, folder)) ? around(child, inside) : [child];
	});
}
