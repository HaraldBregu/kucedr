import { existsSync, readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { mcpPool } from '../agent/tools/mcp/pool';
import { deleteVectorScriptKeys } from '../database/vector_keys';
import { deleteLocalMcpServer } from '../mcp/mcp_local_delete';
import { listLocalMcpServers } from '../mcp/mcp_local_list';
import { mcpLocalRoot } from '../mcp/mcp_local_root';
import { deleteMcpServer } from '../mcp/mcp_server_delete';
import { getMcpServersState } from '../mcp/mcp_store_state';
import { readPluginMcpServers } from './plugins_mcp_read';
import { scanPlugins, refreshPlugins } from './plugins_scan';
import { stopPlugin } from './plugins_stop';
import { pluginsStore } from './plugins_store';
import { phrase } from '../phrase';

export async function removePlugin(id: string): Promise<void> {
	const plugin = scanPlugins().find((item) => item.id === id);
	if (!plugin) throw new Error(phrase('pluginNotInstalled', { id }));
	if (plugin.builtIn) throw new Error(phrase('pluginBuiltIn'));
	// Switched off first, so nothing starts in the folder again while it is deleted.
	pluginsStore.set('enabled', pluginsStore.get('enabled').filter((item) => item !== id));
	await stopPlugin(id, plugin.directory);
	const address = (url: string): string | undefined =>
		URL.canParse(url)
			? new URL(url).href.replace(/\/agents\/tenants\/[^/]+\//, '/agents/tenants/-/')
			: undefined;
	const servers = new Map<string, string | undefined>();
	const local = new Set<string>();
	const scripts: string[] = [];
	const scriptsDirectory = path.join(plugin.directory, 'scripts');
	try {
		for (const server of readPluginMcpServers(plugin.directory).mcp_servers ?? []) {
			const { id: serverId, url } = server as { id: string; url?: unknown };
			if (typeof url === 'string') servers.set(serverId, address(url));
		}
		for (const server of listLocalMcpServers(path.join(plugin.directory, 'mcp')).servers)
			if (server.data.type === 'http') servers.set(server.id, address(server.data.url));
			else local.add(server.id);
		if (existsSync(scriptsDirectory)) scripts.push(...readdirSync(scriptsDirectory));
	} catch {
		scripts.length = 0;
	}
	for (const serverId of [...servers.keys(), ...local]) mcpPool.forget(serverId);
	// Windows keeps the folder until the stopped servers and channels are gone.
	await rm(plugin.directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	refreshPlugins();
	const others = scanPlugins();
	const dropped = scripts.filter(
		(name) => !others.some((other) => other.manifest?.contributes.scripts.includes(name))
	);
	// Channels added to the plugin keep their settings under `<id>:<random>`.
	const kept = ([key]: [string, unknown]): boolean => key !== id && !key.startsWith(`${id}:`);
	pluginsStore.set({
		enabled: pluginsStore.get('enabled').filter((item) => item !== id),
		disabled: pluginsStore.get('disabled').filter((item) => item !== id),
		settings: Object.fromEntries(Object.entries(pluginsStore.get('settings')).filter(kept)),
		secrets: Object.fromEntries(Object.entries(pluginsStore.get('secrets') ?? {}).filter(kept)),
		scriptSettings: Object.fromEntries(
			Object.entries(pluginsStore.get('scriptSettings')).filter(([name]) => !dropped.includes(name))
		),
	});
	if (dropped.length) deleteVectorScriptKeys(dropped);
	for (const server of listLocalMcpServers(mcpLocalRoot()).servers)
		if (
			local.has(server.id) &&
			server.data.type === 'stdio' &&
			path.resolve(server.data.cwd ?? '').startsWith(`${plugin.directory}${path.sep}`)
		)
			deleteLocalMcpServer(server);
	for (const record of getMcpServersState()) {
		if (others.some((other) => other.manifest?.contributes.mcp.includes(record.id))) continue;
		const owned =
			record.type === 'http'
				? servers.get(record.id) !== undefined && servers.get(record.id) === address(record.url)
				: record.cwd !== undefined &&
					path.resolve(record.cwd).startsWith(`${plugin.directory}${path.sep}`);
		if (owned) deleteMcpServer(record.id);
	}
}
