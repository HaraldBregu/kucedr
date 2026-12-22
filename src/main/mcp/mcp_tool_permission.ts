import type { AgentToolPermission } from '../../shared/agent_tools';
import type { McpSettings } from '../../shared/mcp_types';
import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpCatalogStore } from './mcp_catalog_store';
import { mcpToolHash } from './mcp_catalog_tool_hash';
import type { McpToolCatalogSchema } from './mcp_types';

let held: { servers: McpSettings; catalogs: McpToolCatalogSchema } | undefined;

export function getMcpToolPermission(id: string, toolName: string): AgentToolPermission | undefined {
	if (!held) {
		held = { servers: getMcpServers(), catalogs: mcpCatalogStore.get('catalogs') };
		queueMicrotask(() => {
			held = undefined;
		});
	}
	const data = held.servers[id];
	const catalog = held.catalogs[id];
	if (!data || catalog?.identity !== mcpCatalogIdentity(data)) return undefined;
	const tool = catalog.tools.find((entry) => entry.name === toolName);
	if (!tool) return undefined;
	const stored = catalog.permissions?.[toolName];
	if (stored && catalog.permissionHashes?.[toolName] === mcpToolHash(tool)) return stored;
	// A server's own readOnlyHint is not trusted: only the user's choice allows a tool without asking.
	return data.require_approval === 'never' ? 'allow' : 'ask';
}
