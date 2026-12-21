import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pluginsRoot } from './plugins_root';

/** Clears what an install cut short left behind, putting back a replaced plugin that went missing. */
export function recoverPluginInstalls(): void {
	const root = pluginsRoot();
	if (!existsSync(root)) return;
	for (const name of readdirSync(root)) {
		const folder = path.join(root, name);
		const id = /^\.backup-([a-z0-9-]+)\./.exec(name)?.[1];
		try {
			if (id && !existsSync(path.join(root, id))) renameSync(folder, path.join(root, id));
			else if (name.startsWith('.install-') || name.startsWith('.backup-'))
				rmSync(folder, { recursive: true, force: true });
		} catch (error) {
			console.warn(`[plugins] Could not clear ${folder}, left by an interrupted install:`, error);
		}
	}
}
