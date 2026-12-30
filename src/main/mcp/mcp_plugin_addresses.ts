import path from 'node:path';
import { readPluginMcpServers } from '../plugins/plugins_mcp_read';
import { listLocalMcpServers } from './mcp_local_list';

/** The addresses of the remote servers in a plugin's folder, by server id; none when the folder cannot be read. */
export function pluginMcpAddresses(directory: string): Map<string, string> {
	const addresses = new Map<string, string>();
	try {
		for (const server of readPluginMcpServers(directory).mcp_servers ?? []) {
			const { id, url } = server as { id: string; url?: unknown };
			if (typeof url === 'string') addresses.set(id, url);
		}
		for (const { id, data } of listLocalMcpServers(path.join(directory, 'mcp')).servers)
			if (data.type === 'http') addresses.set(id, data.url);
	} catch {
		addresses.clear();
	}
	return addresses;
}
