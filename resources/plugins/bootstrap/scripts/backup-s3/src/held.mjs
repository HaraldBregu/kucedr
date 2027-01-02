import path from 'node:path';
import { fold, realPath } from './protected.mjs';

export function heldPath(file, protectedRoot, held) {
	const resolved = realPath(file);
	for (const name of held?.folders ?? []) {
		const inside = path.relative(fold(realPath(path.join(protectedRoot, name))), fold(resolved));
		if (path.isAbsolute(inside) || inside.split(path.sep)[0] === '..') continue;
		const depth = inside ? inside.split(path.sep).length : 0;
		const segments = resolved.split(path.sep);
		return path.join(held.path, name, ...segments.slice(segments.length - depth));
	}
	return undefined;
}
