import { rmSync } from 'node:fs';
import path from 'node:path';
import type { McpServerInfo } from '../../shared/mcp_types';
import { clearMcpToolCatalog } from './mcp_catalog_clear';
import { mcpLocalRoot } from './mcp_local_root';
import { setLocalMcpEnvironment, setMcpServerInstalled } from './mcp_store_state';
import { mcpServerErrors } from './mcp_server_errors';

export function deleteLocalMcpServer({ id, path: directory }: McpServerInfo, keepLimits = false): void {
	// An entry of servers.json has the whole servers folder as its path.
	if (!directory || path.dirname(path.resolve(directory)) !== mcpLocalRoot()) return;
	rmSync(directory, { recursive: true, force: true });
	setLocalMcpEnvironment(id, '', undefined);
	setMcpServerInstalled(id, false);
	mcpServerErrors.clear();
	clearMcpToolCatalog(id, keepLimits);
}
