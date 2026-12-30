import path from 'node:path';
import { scanPlugins } from '../plugins/plugins_scan';
import { deleteLocalMcpServer } from './mcp_local_delete';
import { listLocalMcpServers } from './mcp_local_list';
import { mcpLocalRoot } from './mcp_local_root';
import { pluginMcpAddresses } from './mcp_plugin_addresses';
import { deleteMcpServer } from './mcp_server_delete';
import { getMcpServersState } from './mcp_store_state';

/**
 * Deletes the saved copies of the servers an updated plugin no longer has, as removing the plugin would, or has turned from remote
 * to local or back; one the user pointed elsewhere stays. Returns the turned ones that were off.
 */
export function dropPluginMcpServers(before: ReadonlyMap<string, string | undefined>, directory: string): Set<string> {
	const after = pluginMcpAddresses(directory);
	const off = new Set<string>();
	const turned = (id: string): boolean =>
		before.has(id) && after.has(id) && (before.get(id) === undefined) !== (after.get(id) === undefined);
	const dropped = (id: string): boolean =>
		(turned(id) || (before.has(id) && !after.has(id))) &&
		!scanPlugins().some((plugin) => plugin.directory !== directory && plugin.manifest?.contributes.mcp.includes(id));
	const inside = (cwd: string | undefined): boolean =>
		cwd !== undefined && path.resolve(cwd).startsWith(`${directory}${path.sep}`);
	const address = (url: string | undefined): string | undefined =>
		url !== undefined && URL.canParse(url)
			? new URL(url).href.replace(/\/agents\/tenants\/[^/]+\//, '/agents/tenants/-/')
			: undefined;
	for (const server of listLocalMcpServers(mcpLocalRoot()).servers)
		if (dropped(server.id) && server.data.type === 'stdio' && inside(server.data.cwd)) {
			if (turned(server.id) && server.data.enabled === false) off.add(server.id);
			deleteLocalMcpServer(server, turned(server.id));
		}
	for (const record of getMcpServersState()) {
		if (!dropped(record.id)) continue;
		const old = address(before.get(record.id));
		if (record.type === 'http' ? old !== undefined && old === address(record.url) : inside(record.cwd)) {
			if (turned(record.id) && record.enabled === false) off.add(record.id);
			deleteMcpServer(record.id, turned(record.id));
		}
	}
	return off;
}
