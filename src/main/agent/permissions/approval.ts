import { getMcpToolPermission } from '../../mcp/mcp_tool_permission';
import type { ToolCapability } from '../execution/capability';
import type { Tool } from '../types';

/** Whether every call needs the user's yes; an Allow the user set on a single MCP tool wins over its server's "always ask". */
export function needsApproval(tool: Tool, capability: ToolCapability | undefined): boolean {
	return (
		capability?.approval === true &&
		!(
			tool.policy?.kind === 'mcp' &&
			getMcpToolPermission(tool.policy.serverId, tool.policy.toolName) === 'allow'
		)
	);
}
