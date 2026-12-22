import { existsSync } from 'node:fs';
import path from 'node:path';
import { CONFIG_NAMES } from '../permissions/config_target';

export function configWrites(roots: readonly string[]): string[] {
	const names = CONFIG_NAMES.flatMap((name) =>
		name === '.git' ? ['.git/hooks', '.git/config'] : [name]
	);
	return roots.flatMap((root) =>
		process.platform === 'darwin'
			? names.map((name) => path.join(existsSync(root) ? root : path.dirname(root), '**', name))
			: names.map((name) => path.join(root, name)).filter((target) => existsSync(target))
	);
}
