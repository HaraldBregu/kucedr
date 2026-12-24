import fs from 'node:fs';
import path from 'node:path';
import { phrase } from '../phrase';

const inside = (parent: string, child: string): boolean => {
	const relative = path.relative(parent, child);
	return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

export function triggerFolder(root: string, folder: string): string {
	const realRoot = fs.realpathSync(root);
	const candidate = path.resolve(realRoot, folder);
	if (!inside(realRoot, candidate)) throw new Error(phrase('triggerOutside', { root }));
	const real = fs.realpathSync(candidate);
	if (!inside(realRoot, real)) throw new Error(phrase('triggerOutside', { root }));
	if (!fs.statSync(real).isDirectory()) throw new Error(phrase('triggerNotFolder'));
	return real;
}
