import { getMcpServersState, setMcpServersState } from './mcp_store_state';
import { clearMcpToolCatalog } from './mcp_catalog_clear';
import { mcpServerErrors } from './mcp_server_errors';

export function deleteMcpServer(id: string, keepLimits = false): void {
	setMcpServersState(getMcpServersState().filter((server) => server.id !== id));
	mcpServerErrors.clear();
	clearMcpToolCatalog(id, keepLimits);
}
