import fs from 'node:fs';
import path from 'node:path';

const inside = (parent: string, child: string): boolean => {
	const relative = path.relative(parent, child);
	return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

export function triggerFolder(root: string, folder: string): string {
	const realRoot = fs.realpathSync(root);
	const candidate = path.resolve(realRoot, folder);
	if (!inside(realRoot, candidate)) throw new Error('The trigger folder is outside the workspace.');
	const real = fs.realpathSync(candidate);
	if (!inside(realRoot, real)) throw new Error('The trigger folder is outside the workspace.');
	if (!fs.statSync(real).isDirectory()) throw new Error('The trigger folder is not a folder.');
	return real;
}
