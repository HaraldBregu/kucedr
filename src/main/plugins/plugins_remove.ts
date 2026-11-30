import { rm } from 'node:fs/promises';
import { listLocalMcpServers } from '../mcp/mcp_local_list';
import { mcpLocalRoot } from '../mcp/mcp_local_root';
import { deleteMcpServer } from '../mcp/mcp_server_delete';
import { setLocalMcpEnvironment, setMcpServerInstalled } from '../mcp/mcp_store_state';
import { scanPlugins, refreshPlugins } from './plugins_scan';
import { pluginsStore } from './plugins_store';

export async function removePlugin(id: string): Promise<void> {
	const plugin = scanPlugins().find((item) => item.id === id);
	if (!plugin) throw new Error(`Plugin "${id}" is not installed.`);
	if (plugin.builtIn) throw new Error('Built-in plugins can be disabled but not removed.');
	await rm(plugin.directory, { recursive: true, force: true });
	refreshPlugins();
	const others = scanPlugins();
	const scripts = (plugin.manifest?.contributes.scripts ?? []).filter(
		(name) => !others.some((other) => other.manifest?.contributes.scripts.includes(name))
	);
	pluginsStore.set({
		enabled: pluginsStore.get('enabled').filter((item) => item !== id),
		settings: Object.fromEntries(
			Object.entries(pluginsStore.get('settings')).filter(([key]) => key !== id)
		),
		secrets: Object.fromEntries(
			Object.entries(pluginsStore.get('secrets') ?? {}).filter(([key]) => key !== id)
		),
		scriptSettings: Object.fromEntries(
			Object.entries(pluginsStore.get('scriptSettings')).filter(([name]) => !scripts.includes(name))
		),
	});
	const kept = new Set([
		...others.flatMap((other) => other.manifest?.contributes.mcp ?? []),
		...listLocalMcpServers(mcpLocalRoot()).servers.map((server) => server.id),
	]);
	for (const server of plugin.manifest?.contributes.mcp ?? []) {
		if (kept.has(server)) continue;
		deleteMcpServer(server);
		setLocalMcpEnvironment(server, '', undefined);
		setMcpServerInstalled(server, false);
	}
}
