import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { listLocalMcpServers } from './mcp_local_list';
import { localMcpIdentity } from './mcp_local_identity';
import { mcpLocalRoot } from './mcp_local_root';
import { testMcpServer } from './mcp_server_test';
import { setLocalMcpEnvironment } from './mcp_store_state';

/** Points the saved copies of an updated plugin's local servers at its new command; settings and env stay. */
export function refreshPluginMcpServers(directory: string): void {
	const copies = listLocalMcpServers(mcpLocalRoot()).servers;
	for (const server of listLocalMcpServers(path.join(directory, 'mcp')).servers) {
		const copy = copies.find((item) => item.id === server.id);
		if (server.data.type !== 'stdio' || copy?.data.type !== 'stdio' || !copy.path) continue;
		if (!path.resolve(copy.data.cwd ?? '').startsWith(`${directory}${path.sep}`)) continue;
		const { command, args, cwd } = server.data;
		if (localMcpIdentity(copy.data) === localMcpIdentity({ command, args, cwd })) continue;
		const manifestPath = path.join(copy.path, 'mcp.json');
		const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
		writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, command, args, cwd }, null, '\t')}\n`, 'utf8');
		setLocalMcpEnvironment(server.id, localMcpIdentity({ command, args, cwd }), copy.data.env);
		void testMcpServer(server.id);
	}
}
