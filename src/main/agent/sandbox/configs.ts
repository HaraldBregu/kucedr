import { existsSync } from 'node:fs';
import path from 'node:path';
import { isFolder } from '../../shared/is_folder';
import { CONFIG_NAMES, GIT_NAMES } from '../permissions/config_target';

export function configWrites(roots: readonly string[]): string[] {
	const git = GIT_NAMES.map((name) => path.join('.git', name));
	const names = CONFIG_NAMES.flatMap((name) => (name === '.git' ? git : [name]));
	return roots.flatMap((root) => {
		const folder = path.join(root, '.git');
		const linked = existsSync(folder) && !isFolder(folder);
		if (process.platform !== 'darwin')
			return [...names, ...(linked ? ['.git'] : [])]
				.map((name) => path.join(root, name))
				.filter((target) => existsSync(target));
		if (!existsSync(root)) return names.map((name) => path.join(path.dirname(root), '**', name));
		return [
			...names.map((name) => path.join(root, '**', name)),
			...(linked ? ['.git'] : git).map((name) => path.join(root, name)),
		];
	});
}
