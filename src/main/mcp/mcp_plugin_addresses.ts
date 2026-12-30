import path from 'node:path';
import { readPluginMcpServers } from '../plugins/plugins_mcp_read';
import { listLocalMcpServers } from './mcp_local_list';

/** The servers in a plugin's folder by id, the remote ones with their address; none when the folder cannot be read. */
export function pluginMcpAddresses(directory: string): Map<string, string | undefined> {
	const addresses = new Map<string, string | undefined>();
	try {
		for (const server of readPluginMcpServers(directory).mcp_servers ?? []) {
			const { id, url } = server as { id: string; url?: unknown };
			if (typeof url === 'string') addresses.set(id, url);
		}
		for (const { id, data } of listLocalMcpServers(path.join(directory, 'mcp')).servers)
			if (data.type === 'http') addresses.set(id, data.url);
			else if (!addresses.has(id)) addresses.set(id, undefined);
	} catch {
		addresses.clear();
	}
	return addresses;
}
