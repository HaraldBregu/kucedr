import { z } from 'zod';
import { getMcpOauth, getMcpServers } from '../../mcp';
import { mcpHeaders } from '../../mcp/headers';
import { findMcpService } from '../../mcp/manifest';

const input = z.object({
	serverId: z.string().min(1),
	force: z.boolean().optional(),
	toolName: z.string().optional(),
	serverName: z.string().optional(),
});

export interface McpAuthorizationCheck {
	readonly status: 'already_authorized' | 'authorization_required';
	readonly serverId: string;
	readonly serverName?: string;
	readonly message?: string;
}

// Run by the runner itself, never by the model: says whether the chat must show the authorization card.
export function checkMcpAuthorization(args: Record<string, unknown>): McpAuthorizationCheck {
	const { serverId, force } = input.parse(args);
	const server = getMcpServers()[serverId];
	if (!server || server.type !== 'http' || server.enabled === false)
		throw new Error(`No enabled remote MCP server "${serverId}".`);
	const service = findMcpService(server.url);
	const oauth = getMcpOauth(serverId);
	if (service?.oauth?.credentials_required && !server.token && !oauth.client_id)
		throw new Error(`${serverId} requires a personal access token in MCP Settings.`);
	const headers = mcpHeaders(service, server.settings);
	if (service?.authentication === 'api-key' && !server.token && !headers)
		throw new Error(`${serverId} needs its settings filled in MCP Settings.`);
	if (
		server.token ||
		headers ||
		service?.authentication === 'none' ||
		(!force && oauth.tokens?.access_token)
	)
		return { status: 'already_authorized', serverId };
	return {
		status: 'authorization_required',
		serverId,
		serverName: server.name?.trim() || serverId,
		message: 'Wait for the user to authorize this server from the chat card before using its tools.',
	};
}
