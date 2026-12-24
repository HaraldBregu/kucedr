import { existsSync } from 'node:fs';
import os from 'node:os';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from '../permissions/permissions_path';

export function reachable(targets: readonly string[], opened: readonly string[]): string[] {
	const home = realPath(os.homedir());
	const roots = opened.map(realPath);
	return [...new Set(targets.map(realPath))].filter(
		(target) =>
			existsSync(target) &&
			(!isPathWithin(home, target) || roots.some((root) => isPathWithin(root, target)))
	);
}
