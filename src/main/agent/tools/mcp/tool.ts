import { callTool, getMcpOauth, type McpCallResult, type McpClient } from '../../../mcp';
import { getMcpServers } from '../../../mcp';
import { findMcpService } from '../../../mcp/manifest';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { jsonTool } from '../tool';
import type { JSONSchema } from '../../types';
import type { McpApprovalPolicy } from '../../../../shared/mcp_types';
import { ImageOutput } from '../image_output';
import { closed } from './closed';
import { mcpOutputImages } from './images';
import { MCP_CONNECT_TIMEOUT_MS, MCP_MAX_OUTPUT_BYTES, MCP_TOOL_TIMEOUT_MS } from './limits';
import { mcpToolName } from './name';
import { mcpOutputText } from './output';
import { mcpInputParser } from './schema';
import { phrase } from '../../../phrase';

export function mcpTool(
	client: McpClient | (() => Promise<McpClient>),
	toolName: string,
	description: string,
	schema: JSONSchema,
	serverId: string,
	approval?: McpApprovalPolicy,
	runtimeName = mcpToolName(serverId, toolName, new Set()),
	readOnly = false,
	resetConnection?: () => Promise<void>
) {
	const parseInput = mcpInputParser(schema);
	const built = jsonTool({
		id: runtimeName,
		category: 'integration',
		name: toolName.charAt(0).toUpperCase() + toolName.slice(1).replaceAll('_', ' '),
		description,
		policy: { kind: 'mcp', serverId, toolName },
		capability: {
			effects: readOnly ? ['read'] : ['external'],
			approval: approval === 'always',
		},
		timeoutMs: MCP_CONNECT_TIMEOUT_MS + MCP_TOOL_TIMEOUT_MS,
		maxOutputBytes: MCP_MAX_OUTPUT_BYTES,
		parseInput,
		schema,
		execute: async (input, signal) => {
			let connected: McpClient | undefined;
			try {
				connected = typeof client === 'function' ? await client() : client;
				const result = (await callTool(
					connected,
					toolName,
					input,
					MCP_TOOL_TIMEOUT_MS,
					signal
				)) as McpCallResult;
				const text = mcpOutputText(result);
				if (result.isError) throw new Error(text || `MCP tool ${toolName} failed.`);
				const images = mcpOutputImages(result);
				return images.length ? new ImageOutput(text, images) : text;
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				if (
					error instanceof UnauthorizedError ||
					/unauthori[sz]ed|(?:^|\bHTTP\W{0,3}|\bstatus(?: code)?\W{0,3})401\b|authentication required|insufficient_scope/i.test(message) ||
					message.includes(phrase('mcpConnectFirst'))
				) {
					const server = getMcpServers()[serverId];
					if (
						server?.type === 'http' &&
						!server.token &&
						findMcpService(server.url)?.authentication !== 'api-key' &&
						(!findMcpService(server.url)?.oauth?.credentials_required || getMcpOauth(serverId).client_id)
					) {
						await resetConnection?.();
						return {
							status: 'authorization_required',
							serverId,
							serverName: server.name?.trim() || serverId,
						};
					}
				}
				if (
					(connected !== undefined && connected.transport === undefined) ||
					(error instanceof StreamableHTTPError && error.code === 404)
				) {
					await resetConnection?.();
				}
				throw error;
			}
		},
	});
	return { ...built, access: (input: Record<string, unknown>) => closed(input, readOnly) };
}
