import type { McpRegistry, McpServerInfo } from '../../shared/mcp_types';
import { listConfiguredMcpServers } from './mcp_configured_list';
import { listLocalMcpServers } from './mcp_local_list';
import { mcpServerRoots } from './mcp_server_roots';
import { pluginServerDisabled } from './mcp_plugin_disabled';
import { installedLocalServer } from './mcp_local_installed';
import { getInstalledMcpServers } from './mcp_store_state';
import { envNames } from './mcp_env_names';
import { disabledPluginServer } from './mcp_disabled_plugin_server';
import { mcpServerState } from './mcp_server_state';

export function listMcpRegistry(): McpRegistry {
	const local = listLocalMcpServers(mcpServerRoots());
	const installed = getInstalledMcpServers();
	const fromDisabledPlugin = disabledPluginServer();
	const configured = new Map<string, McpServerInfo>();
	for (const [id, data] of Object.entries(listConfiguredMcpServers())) {
		configured.set(id, { id, source: 'configured', data });
	}
	for (const server of local.servers) {
		const collision = configured.get(server.id);
		if (collision) {
			configured.set(server.id, {
				...collision,
				diagnostic: `Local server at ${server.path ?? server.id} is ignored because a configured server uses the same ID.`,
			});
			continue;
		}
		configured.set(server.id, installedLocalServer(pluginServerDisabled(server), installed));
	}
	return {
		servers: [...configured.values()]
			.map((server) => {
				const { tools, error } = mcpServerState(server.id);
				const off = fromDisabledPlugin({ id: server.id, ...server.data }) ? 'Its plugin is turned off.' : error;
				return { ...envNames(server), toolCount: tools, diagnostic: server.diagnostic ?? off };
			})
			.sort((a, b) => a.id.localeCompare(b.id)),
		diagnostics: local.diagnostics,
	};
}
