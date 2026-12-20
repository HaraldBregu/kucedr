import { MCP_TOOL_TIMEOUT_MS } from '../agent/tools/mcp/limits';
import type { McpCallToolResult, McpClient } from './mcp_types';

export function callTool(
	client: McpClient,
	name: string,
	args?: Record<string, unknown>,
	timeout = MCP_TOOL_TIMEOUT_MS,
	signal?: AbortSignal
): McpCallToolResult {
	return client.callTool({ name, arguments: args }, undefined, { timeout, signal });
}
