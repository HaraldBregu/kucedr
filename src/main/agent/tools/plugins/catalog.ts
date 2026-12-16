import { listPlugins } from '../../../plugins';
import { listCatalog } from '../../../plugins/plugins_catalog';
import { compareVersions } from '../../../plugins/plugins_version_compare';

export async function catalog(): Promise<Array<Record<string, unknown>>> {
	const local = new Map(listPlugins().map((plugin) => [plugin.id, plugin.version]));
	return (await listCatalog()).map(({ icon: _icon, iconDark: _iconDark, ...plugin }) => {
		const version = local.get(plugin.id);
		return {
			...plugin,
			installed: local.has(plugin.id),
			...(version && { installedVersion: version }),
			update: local.has(plugin.id) && (!version || compareVersions(plugin.version, version) > 0),
		};
	});
}
