import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpCatalogStore } from './mcp_catalog_store';

export function getMcpInstructions(id: string): string | undefined {
	const data = getMcpServers()[id];
	const catalog = mcpCatalogStore.get('catalogs')[id];
	return data && catalog?.identity === mcpCatalogIdentity(data) ? catalog.instructions : undefined;
}
