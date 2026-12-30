import fs from 'node:fs';
import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from './permissions_path';

export type SeenRoots = Map<string, { path: string; identity: string | undefined }>;

// seen: what the roots resolve to, for a caller that asks about many targets at once.
export function within(target: string, seen: SeenRoots = new Map()): (root: string) => boolean {
	const fold = (value: string): string =>
		process.platform === 'darwin' || process.platform === 'win32' ? value.toLowerCase() : value;
	const identify = (file: string): string | undefined => {
		try {
			const stat = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
			return stat && stat.ino !== 0n ? `${stat.dev}:${stat.ino}` : undefined;
		} catch {
			return undefined;
		}
	};
	const resolvedTarget = realPath(target);
	let identities: Set<string | undefined> | undefined;
	return (root) => {
		let known = seen.get(root);
		if (!known) {
			const resolved = realPath(root);
			seen.set(root, (known = { path: resolved, identity: identify(resolved) }));
		}
		if (isPathWithin(fold(known.path), fold(resolvedTarget))) return true;
		const { identity } = known;
		if (!identity) return false;
		if (!identities) {
			identities = new Set();
			for (let current = resolvedTarget; ; current = path.dirname(current)) {
				identities.add(identify(current));
				if (path.dirname(current) === current) break;
			}
		}
		return identities.has(identity);
	};
}
