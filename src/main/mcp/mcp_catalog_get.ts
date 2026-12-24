import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpCatalogs } from './mcp_catalogs';

export function getMcpToolCatalog(id: string): Tool[] | undefined {
	const data = getMcpServers()[id];
	const catalog = mcpCatalogs()[id];
	return data && catalog?.identity === mcpCatalogIdentity(data) ? catalog.tools : undefined;
}
