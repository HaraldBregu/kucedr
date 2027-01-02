import type { McpSettings } from '../../shared/mcp_types';
import { getInstalledMcpServers, getMcpServersState, setMcpServersState } from './mcp_store_state';
import { installedLocalServer } from './mcp_local_installed';
import { splitRecord } from './mcp_split_record';
import type { McpOAuthState, McpRecord } from './mcp_types';
import { listLocalMcpServers } from './mcp_local_list';
import { mcpServerRoots } from './mcp_server_roots';
import { pluginServerDisabled } from './mcp_plugin_disabled';
import { mergeMcpRecord } from './mcp_record_merge';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { clearMcpToolCatalog } from './mcp_catalog_clear';
import { disabledPluginServer } from './mcp_disabled_plugin_server';
import { mcpServerErrors } from './mcp_server_errors';
import { phrase } from '../phrase';

export function getMcpServers(): McpSettings {
	const servers: McpSettings = {};
	const fromDisabledPlugin = disabledPluginServer();
	for (const record of getMcpServersState()) {
		if (fromDisabledPlugin(record)) continue;
		servers[record.id] = splitRecord(record).data;
	}
	const installed = getInstalledMcpServers();
	for (const server of listLocalMcpServers(mcpServerRoots()).servers) {
		if (!servers[server.id] && !fromDisabledPlugin({ id: server.id, ...server.data }))
			servers[server.id] = installedLocalServer(pluginServerDisabled(server), installed).data;
	}
	return servers;
}

export function setMcpServers(servers: McpSettings): void {
	const current = new Map(getMcpServersState().map((record) => [record.id, record]));
	const next: McpRecord[] = [];
	for (const [id, data] of Object.entries(servers)) {
		next.push(mergeMcpRecord(id, data, current.get(id)));
	}
	setMcpServersState(next);
	mcpServerErrors.clear();
	for (const [id, previous] of current) {
		const updated = next.find((record) => record.id === id);
		if (!updated || mcpCatalogIdentity(previous) !== mcpCatalogIdentity(updated))
			clearMcpToolCatalog(id, Boolean(updated));
	}
}

export function getMcpOauth(id: string): McpOAuthState {
	const record = getMcpServersState().find((entry) => entry.id === id);
	return record ? splitRecord(record).auth : {};
}

export function saveMcpOauth(id: string, state: McpOAuthState): void {
	const record = getMcpServersState().find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('mcpNoServer', { id }));
	setMcpServersState(
		getMcpServersState().map((entry) =>
			entry.id === id ? ({ id, ...splitRecord(entry).data, ...state } as McpRecord) : entry
		)
	);
}
