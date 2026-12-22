import type { McpTestResult } from '../../shared/mcp_types';
import { close } from './mcp_client_close';
import { connect } from './mcp_client_connect';
import { listTools } from './mcp_client_list_tools';
import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { saveMcpToolCatalog } from './mcp_catalog_save';
import { mcpServerErrors } from './mcp_server_errors';
import { mcpToolDetails } from './mcp_tool_details';
import type { McpClient } from './mcp_types';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export async function testMcpServer(id: string): Promise<McpTestResult> {
	const started = Date.now();
	const data = getMcpServers()[id];
	if (!data) {
		return { ok: false, tools: [], toolCount: 0, durationMs: 0, error: `No MCP server "${id}".` };
	}
	const identity = mcpCatalogIdentity(data);
	let client: McpClient | undefined;
	try {
		client = await connect(id, data, 15_000);
		const signal = AbortSignal.timeout(60_000);
		const tools: Tool[] = [];
		const cursors = new Set<string>();
		let cursor: string | undefined;
		do {
			const result = await listTools(client, 15_000, signal, cursor);
			tools.push(...result.tools);
			cursor = result.nextCursor;
			if (cursor && cursors.has(cursor)) throw new Error('MCP tool catalog repeated a page cursor.');
			if (cursor) cursors.add(cursor);
			if (cursors.size > 100) throw new Error('MCP tool catalog has more than 100 pages.');
		} while (cursor);
		const current = getMcpServers()[id];
		if (!current || mcpCatalogIdentity(current) !== identity)
			throw new Error('The server settings changed while its tools were listed. Try again.');
		saveMcpToolCatalog(id, tools, client.getInstructions());
		mcpServerErrors.delete(identity);
		const toolDetails = mcpToolDetails(id, tools);
		return {
			ok: true,
			tools: toolDetails.map((tool) => tool.name),
			toolDetails,
			toolCount: toolDetails.length,
			durationMs: Date.now() - started,
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		mcpServerErrors.set(identity, message);
		return {
			ok: false,
			tools: [],
			toolCount: 0,
			durationMs: Date.now() - started,
			error: message,
		};
	} finally {
		if (client) await close(client).catch(() => {});
	}
}
