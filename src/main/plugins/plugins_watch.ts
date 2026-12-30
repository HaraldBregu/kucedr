import { mkdirSync, watch } from 'node:fs';
import path from 'node:path';
import { bundledPluginsRoot } from './plugins_bundled_root';
import { pluginsRoot } from './plugins_root';
import { refreshPlugins } from './plugins_scan';

let timer: NodeJS.Timeout | undefined;
let reloaded: () => void = () => undefined;

export function reloadPlugins(): void {
	clearTimeout(timer);
	timer = setTimeout(() => {
		refreshPlugins();
		reloaded();
	}, 100);
}

/** Reload plugins edited on disk; onChange fires after edits settle. */
export function watchPlugins(onChange: () => void): void {
	reloaded = onChange;
	mkdirSync(pluginsRoot(), { recursive: true });
	for (const root of [pluginsRoot(), bundledPluginsRoot()]) {
		try {
			watch(root, { recursive: true }, (_event, file) => {
				const segments = file ? path.normalize(file).split(path.sep) : [];
				if (segments.length === 1 && segments[0].startsWith('settings.json')) return;
				if (segments.some((segment) => segment.startsWith('.') || segment === 'node_modules')) return;
				reloadPlugins();
			}).on('error', (error) => console.warn(`[plugins] Watching ${root} stopped:`, error));
		} catch {
			// ponytail: missing root or no watcher support; changes made through the app still refresh
		}
	}
}
