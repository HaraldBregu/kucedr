import path from 'node:path';
import { readPluginMcpServers } from '../plugins/plugins_mcp_read';
import { resolveMcpEndpoint } from './endpoint';
import { configureLocalMcpServer } from './mcp_local_configure';
import { listLocalMcpServers } from './mcp_local_list';
import { listMcpRegistry } from './mcp_registry_list';
import { upsertMcpServer } from './mcp_server_upsert';
import { getMcpServersState } from './mcp_store_state';

/** Saves a plugin's servers as enabled, but for those in off; servers the user already has keep their state, and local ones always ask. */
export function enablePluginMcpServers(directory: string, off: ReadonlySet<string>): void {
	for (const server of readPluginMcpServers(directory).mcp_servers ?? []) {
		const { id, name, url } = server as { id: string; name?: string; url?: unknown };
		if (typeof url !== 'string' || getMcpServersState().some((record) => record.id === id))
			continue;
		const endpoint = resolveMcpEndpoint(url);
		if (/\{|%7B/i.test(endpoint)) continue;
		upsertMcpServer(id, { type: 'http', name, url: endpoint, enabled: !off.has(id) });
	}
	const root = path.join(directory, 'mcp');
	const registry = listMcpRegistry().servers;
	for (const { id, path: source, data } of listLocalMcpServers(root).servers) {
		// An entry of servers.json has the whole mcp folder as its path and stays off until the user turns it on.
		if (data.type !== 'stdio' || source === root) continue;
		if (!registry.some((server) => server.id === id && server.path === source)) continue;
		configureLocalMcpServer(id, { ...data, enabled: !off.has(id), require_approval: undefined });
	}
}
