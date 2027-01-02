import { getMcpToolCatalog } from './mcp_catalog_get';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpServerErrors } from './mcp_server_errors';
import { getMcpServers } from './mcp_store';

export function mcpServerState(id: string): {
	readonly enabled: boolean;
	readonly tools?: number;
	readonly error?: string;
} {
	const data = getMcpServers()[id];
	if (!data || data.enabled === false) return { enabled: false };
	const tools = getMcpToolCatalog(id)?.length;
	const error = mcpServerErrors.get(mcpCatalogIdentity(data));
	return { enabled: true, ...(tools === undefined ? {} : { tools }), ...(error ? { error } : {}) };
}
