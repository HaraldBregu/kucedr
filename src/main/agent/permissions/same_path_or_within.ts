import fs from 'node:fs';
import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from './permissions_path';

export function samePathOrWithin(target: string, root: string): boolean {
	const fold = (value: string): string =>
		process.platform === 'darwin' || process.platform === 'win32' ? value.toLowerCase() : value;
	const identify = (file: string): fs.BigIntStats | undefined => {
		try {
			return fs.statSync(file, { bigint: true, throwIfNoEntry: false });
		} catch {
			return undefined;
		}
	};
	const resolvedTarget = realPath(target);
	const resolvedRoot = realPath(root);
	if (isPathWithin(fold(resolvedRoot), fold(resolvedTarget))) return true;
	const identity = identify(resolvedRoot);
	if (!identity || identity.ino === 0n) return false;
	for (let current = resolvedTarget; ; current = path.dirname(current)) {
		const stat = identify(current);
		if (stat && stat.dev === identity.dev && stat.ino === identity.ino) return true;
		if (path.dirname(current) === current) return false;
	}
}
