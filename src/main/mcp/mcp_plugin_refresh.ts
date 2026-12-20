import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { listLocalMcpServers } from './mcp_local_list';
import { localMcpIdentity } from './mcp_local_identity';
import { mcpLocalRoot } from './mcp_local_root';
import { getMcpServers } from './mcp_store';
import { testMcpServer } from './mcp_server_test';
import { setLocalMcpEnvironment } from './mcp_store_state';

/** Points the saved copies of an updated plugin's local servers at its new command, keeping settings and env, and lists their tools again. */
export function refreshPluginMcpServers(directory: string): void {
	const copies = listLocalMcpServers(mcpLocalRoot()).servers;
	for (const server of listLocalMcpServers(path.join(directory, 'mcp')).servers) {
		if (server.data.type !== 'stdio') continue;
		const copy = copies.find((item) => item.id === server.id);
		const { command, args, cwd } = server.data;
		if (
			copy?.data.type === 'stdio' &&
			copy.path &&
			path.resolve(copy.data.cwd ?? '').startsWith(`${directory}${path.sep}`) &&
			localMcpIdentity(copy.data) !== localMcpIdentity({ command, args, cwd })
		) {
			const manifestPath = path.join(copy.path, 'mcp.json');
			const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
			writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, command, args, cwd }, null, '\t')}\n`, 'utf8');
			setLocalMcpEnvironment(server.id, localMcpIdentity({ command, args, cwd }), copy.data.env);
		}
		// The catalog is keyed by command, not by plugin version, so an update can add tools unseen.
		if (getMcpServers()[server.id]?.enabled !== false) void testMcpServer(server.id);
	}
}
