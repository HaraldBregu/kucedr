import path from 'node:path';
import { realPath } from '../shared/real_path';
import { pickedFiles } from './picked';

export function readable(filePath: string, roots: readonly string[]): boolean {
	if (pickedFiles().includes(filePath)) return true;
	const real = realPath(filePath);
	return roots.some((root) => {
		const relative = path.relative(realPath(root), real);
		return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
	});
}
