import { readPluginMcpServers } from '../plugins/plugins_mcp_read';
import { resolveMcpEndpoint } from './endpoint';
import { upsertMcpServer } from './mcp_server_upsert';
import { getMcpServersState } from './mcp_store_state';

/** Saves a plugin's remote servers as enabled; servers the user already has keep their state. */
export function enablePluginMcpServers(directory: string): void {
	for (const server of readPluginMcpServers(directory).mcp_servers ?? []) {
		const { id, name, url } = server as { id: string; name?: string; url?: unknown };
		if (typeof url !== 'string' || getMcpServersState().some((record) => record.id === id))
			continue;
		const endpoint = resolveMcpEndpoint(url);
		if (/\{|%7B/i.test(endpoint)) continue;
		upsertMcpServer(id, { type: 'http', name, url: endpoint, enabled: true });
	}
}
