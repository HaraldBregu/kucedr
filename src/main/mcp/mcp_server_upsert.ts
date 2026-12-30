import type { McpData } from '../../shared/mcp_types';
import { getMcpServersState, setMcpServersState } from './mcp_store_state';
import { mergeMcpRecord } from './mcp_record_merge';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { clearMcpToolCatalog } from './mcp_catalog_clear';
import { mcpServerErrors } from './mcp_server_errors';

export function upsertMcpServer(id: string, data: McpData): void {
	const current = getMcpServersState();
	const existing = current.find((server) => server.id === id);
	const next = mergeMcpRecord(id, data, existing);
	setMcpServersState([...current.filter((server) => server.id !== id), next]);
	mcpServerErrors.clear();
	if (existing && mcpCatalogIdentity(existing) !== mcpCatalogIdentity(next))
		clearMcpToolCatalog(id, true);
}
