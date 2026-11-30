import { existsSync, readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { resolveMcpEndpoint } from '../mcp/endpoint';
import { listLocalMcpServers } from '../mcp/mcp_local_list';
import { deleteMcpServer } from '../mcp/mcp_server_delete';
import { getMcpServersState } from '../mcp/mcp_store_state';
import { readPluginMcpServers } from './plugins_mcp_read';
import { scanPlugins, refreshPlugins } from './plugins_scan';
import { pluginsStore } from './plugins_store';

export async function removePlugin(id: string): Promise<void> {
	const plugin = scanPlugins().find((item) => item.id === id);
	if (!plugin) throw new Error(`Plugin "${id}" is not installed.`);
	if (plugin.builtIn) throw new Error('Built-in plugins can be disabled but not removed.');
	const servers = new Map<string, string>();
	try {
		for (const server of readPluginMcpServers(plugin.directory).mcp_servers ?? []) {
			const { id: serverId, url } = server as { id: string; url?: unknown };
			if (typeof url === 'string') servers.set(serverId, resolveMcpEndpoint(url));
		}
		for (const server of listLocalMcpServers(path.join(plugin.directory, 'mcp')).servers)
			if (server.data.type === 'http') servers.set(server.id, server.data.url);
	} catch {
		servers.clear();
	}
	const scriptsDirectory = path.join(plugin.directory, 'scripts');
	const scripts = existsSync(scriptsDirectory) ? readdirSync(scriptsDirectory) : [];
	await rm(plugin.directory, { recursive: true, force: true });
	refreshPlugins();
	const others = scanPlugins();
	const dropped = scripts.filter(
		(name) => !others.some((other) => other.manifest?.contributes.scripts.includes(name))
	);
	pluginsStore.set({
		enabled: pluginsStore.get('enabled').filter((item) => item !== id),
		disabled: pluginsStore.get('disabled').filter((item) => item !== id),
		settings: Object.fromEntries(
			Object.entries(pluginsStore.get('settings')).filter(([key]) => key !== id)
		),
		secrets: Object.fromEntries(
			Object.entries(pluginsStore.get('secrets') ?? {}).filter(([key]) => key !== id)
		),
		scriptSettings: Object.fromEntries(
			Object.entries(pluginsStore.get('scriptSettings')).filter(([name]) => !dropped.includes(name))
		),
	});
	for (const record of getMcpServersState()) {
		const url = servers.get(record.id);
		if (!url || record.type !== 'http' || !URL.canParse(url) || !URL.canParse(record.url)) continue;
		if (others.some((other) => other.manifest?.contributes.mcp.includes(record.id))) continue;
		if (new URL(record.url).href === new URL(url).href) deleteMcpServer(record.id);
	}
}
