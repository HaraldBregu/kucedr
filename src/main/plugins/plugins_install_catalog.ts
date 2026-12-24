import type { PluginInfo } from '../../shared/plugin_types';
import { listCatalog } from './plugins_catalog';
import { downloadPlugin, type DownloadOptions } from './plugins_download';
import { phrase } from '../phrase';

// The archive must match the checksum the registry pinned and be the plugin and version it lists,
// so a re-uploaded asset or a moved tag cannot install other code, or replace another plugin.
export async function installCatalogPlugin(
	id: string,
	options?: DownloadOptions
): Promise<PluginInfo> {
	const plugin = (await listCatalog()).find((entry) => entry.id === id);
	if (!plugin) throw new Error(phrase('pluginNotListed', { id }));
	if (!plugin.integrity)
		throw new Error(phrase('pluginNoChecksum', { id }));
	return downloadPlugin(plugin.url, plugin.integrity, {
		...options,
		path: plugin.path,
		expected: { id: plugin.id, version: plugin.version },
	});
}
