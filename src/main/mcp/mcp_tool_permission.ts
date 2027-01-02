import type { AgentToolPermission } from '../../shared/agent_tools';
import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpCatalogs } from './mcp_catalogs';
import { mcpToolHash } from './mcp_catalog_tool_hash';

export function getMcpToolPermission(id: string, toolName: string): AgentToolPermission | undefined {
	const data = getMcpServers()[id];
	const catalog = mcpCatalogs()[id];
	const stored =
		catalog?.permissions && Object.hasOwn(catalog.permissions, toolName)
			? catalog.permissions[toolName]
			: undefined;
	// Only an Allow is bound to the definition it was given to; a stricter choice stays with the tool's name.
	if (stored && stored !== 'allow') return stored;
	if (!data || catalog?.identity !== mcpCatalogIdentity(data)) return undefined;
	const tool = catalog.tools.find((entry) => entry.name === toolName);
	if (!tool) return undefined;
	if (stored && catalog.permissionHashes?.[toolName] === mcpToolHash(tool)) return stored;
	// A server's own readOnlyHint is not trusted: only the user's choice allows a tool without asking.
	return data.require_approval === 'never' ? 'allow' : 'ask';
}
