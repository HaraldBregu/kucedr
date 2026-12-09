import { getMcpServers, getMcpToolCatalog, startMcpCatalogBackfill } from '../../../mcp';
import type { JSONSchema, McpDiscoveryDiagnostics, Tool } from '../../types';
import type { DiscoveredMcpTool } from '../../runner/run_discovery';
import { MCP_MAX_TOOLS } from './limits';
import { mcpToolName } from './name';
import { mcpPool, type PooledMcpClient } from './pool';
import { mcpTool } from './tool';

export async function loadMcpTools(
	signal?: AbortSignal,
	only?: readonly string[]
): Promise<{
	tools: Tool[];
	entries: DiscoveredMcpTool[];
	uncataloged: Array<{ serverId: string; serverName: string }>;
	diagnostics: McpDiscoveryDiagnostics;
	close: () => Promise<void>;
}> {
	signal?.throwIfAborted();
	await startMcpCatalogBackfill();
	const tools: Tool[] = [];
	const entries: DiscoveredMcpTool[] = [];
	const uncataloged: Array<{ serverId: string; serverName: string }> = [];
	const held = new Map<string, PooledMcpClient>();
	const servers = Object.entries(getMcpServers())
		.filter(([id]) => !only || only.includes(id))
		.sort(([left], [right]) => left.localeCompare(right));
	const enabledServers = servers.filter(([, data]) => data.enabled !== false);
	const diagnostics: McpDiscoveryDiagnostics = {
		configuredServers: servers.length,
		enabledServers: enabledServers.length,
		connectedServers: 0,
		listedTools: 0,
		loadedTools: 0,
		rejectedTools: 0,
		truncated: false,
		failures: [],
	};
	const usedNames = new Set<string>();
	let closed = false;

	for (const [id, data] of enabledServers) {
		const listed = getMcpToolCatalog(id);
		if (!listed) {
			if (data.type === 'http')
				uncataloged.push({ serverId: id, serverName: data.name?.trim() || id });
			continue;
		}
		for (const [index, listedTool] of listed.entries()) {
			if (tools.length >= MCP_MAX_TOOLS) {
				diagnostics.truncated = true;
				diagnostics.rejectedTools += listed.length - index;
				diagnostics.failures.push({ serverId: id, phase: 'limit' });
				break;
			}
			try {
				const runtimeName = mcpToolName(id, listedTool.name, usedNames);
				const configured = mcpTool(
					async () => {
						if (closed) throw new Error('MCP run has ended.');
						let connection = held.get(id);
						if (!connection || connection.dropped) {
							if (connection) mcpPool.release(connection);
							connection = mcpPool.acquire(id, data);
							held.set(id, connection);
							void connection.client.then(() => (diagnostics.connectedServers += 1), () => undefined);
						}
						const client = await connection.client;
						if (closed) throw new Error('MCP run has ended.');
						return client;
					},
					listedTool.name,
					listedTool.description ?? '',
					listedTool.inputSchema as JSONSchema,
					id,
					data.require_approval,
					runtimeName,
					listedTool.annotations?.readOnlyHint === true,
					async () => {
						const connection = held.get(id);
						if (connection) mcpPool.drop(connection);
					}
				);
				tools.push(configured);
				entries.push({ tool: configured, serverId: id, serverName: data.name?.trim() || id });
				usedNames.add(runtimeName);
				diagnostics.loadedTools += 1;
			} catch {
				diagnostics.rejectedTools += 1;
				diagnostics.failures.push({ serverId: id, phase: 'schema', toolName: listedTool.name });
			}
		}
	}

	return {
		tools,
		entries,
		uncataloged,
		diagnostics,
		close: async () => {
			if (closed) return;
			closed = true;
			for (const connection of held.values()) mcpPool.release(connection);
			held.clear();
		},
	};
}
