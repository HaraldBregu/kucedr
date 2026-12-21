import type { PluginInfo } from '../../shared/plugin_types';
import { listCatalog } from './plugins_catalog';
import { downloadPlugin, type DownloadOptions } from './plugins_download';

// The archive must match the checksum the registry pinned and be the plugin and version it lists,
// so a re-uploaded asset or a moved tag cannot install other code, or replace another plugin.
export async function installCatalogPlugin(
	id: string,
	options?: DownloadOptions
): Promise<PluginInfo> {
	const plugin = (await listCatalog()).find((entry) => entry.id === id);
	if (!plugin) throw new Error(`"${id}" is not in the plugin catalog.`);
	if (!plugin.integrity)
		throw new Error(`"${id}" has no checksum in the plugin catalog, so it cannot be installed.`);
	return downloadPlugin(plugin.url, plugin.integrity, {
		...options,
		path: plugin.path,
		expected: { id: plugin.id, version: plugin.version },
	});
}
