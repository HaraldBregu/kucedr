import { z } from 'zod';
import { tool } from '../tool';
import { installCatalogPlugin, listPlugins } from '../../../plugins';
import { listCatalog } from '../../../plugins/plugins_catalog';
import { compareVersions } from '../../../plugins/plugins_version_compare';
import type { PluginInfo } from '../../../../shared/plugin_types';

function installed({ icon: _icon, iconDark: _iconDark, ...plugin }: PluginInfo): Omit<PluginInfo, 'icon' | 'iconDark'> {
	return plugin;
}

async function catalog(): Promise<Array<Record<string, unknown>>> {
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

export const pluginTool = tool({
	id: 'plugin_tool',
	category: 'system',
	name: 'Plugin',
	description:
		'Find and install Kucedr plugins (providers, models, MCP servers, themes, scripts and more). action list returns the plugins installed on this machine. action catalog returns the plugins in the remote registry, each marked installed and update. action info returns one plugin by id: its installed state and its registry entry. action install downloads a plugin from the registry by id and installs it, or updates it to the registry version; it asks the user first.',
	inputSchema: z.object({
		action: z.enum(['list', 'catalog', 'info', 'install']),
		id: z.string().min(1).optional().describe('info, install: the plugin id, as list or catalog returns it.'),
	}),
	execute: async ({ action, id }, signal) => {
		if (action === 'list') return { plugins: listPlugins().map(installed) };
		if (action === 'catalog') return { plugins: await catalog() };
		if (!id) throw new Error(`${action} needs id.`);
		if (action === 'info') {
			const local = listPlugins().find((plugin) => plugin.id === id);
			const remote = (await catalog()).find((plugin) => plugin.id === id);
			if (!local && !remote) throw new Error(`No plugin "${id}" is installed or in the registry.`);
			return { ...(local && { installed: installed(local) }), ...(remote && { registry: remote }) };
		}
		return { installed: installed(await installCatalogPlugin(id, { signal })) };
	},
});
