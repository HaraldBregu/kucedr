import { z } from 'zod';
import { getMcpOauth, getMcpServers } from '../../../mcp';
import { findMcpService } from '../../../mcp/manifest';
import { tool } from '../tool';

// Run by the runner itself, never offered to the model: it raises the in-chat authorization card.
export function requestMcpAuthorizationTool() {
	return tool({
		id: 'request_mcp_authorization',
		category: 'integration',
		name: 'Request MCP authorization',
		description: 'Check saved OAuth authorization for an MCP server and show the in-chat authorization card when it is missing.',
		capability: { effects: ['read'] },
		inputSchema: z.object({
			serverId: z.string().min(1),
			force: z.boolean().optional(),
			toolName: z.string().optional(),
			serverName: z.string().optional(),
		}),
		execute: ({ serverId, force }) => {
			const server = getMcpServers()[serverId];
			if (!server || server.type !== 'http' || server.enabled === false)
				throw new Error(`No enabled remote MCP server "${serverId}".`);
			if (findMcpService(server.url)?.oauth?.credentials_required && !server.client_id)
				throw new Error(`${serverId} requires a personal access token in MCP Settings.`);
			if (server.token || (!force && getMcpOauth(serverId).tokens?.access_token))
				return { status: 'already_authorized' as const, serverId };
			return {
				status: 'authorization_required' as const,
				serverId,
				serverName: server.name?.trim() || serverId,
				message: 'Wait for the user to authorize this server from the chat card before using its tools.',
			};
		},
	});
}
