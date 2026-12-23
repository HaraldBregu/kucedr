import { getMcpInstructions, getMcpServers, getMcpToolCatalog, startMcpCatalogBackfill } from '../../../mcp';
import type { JSONSchema, McpDiscoveryDiagnostics, Tool } from '../../types';
import type { DiscoveredMcpTool } from '../../runner/run_discovery';
import { mcpCatalogIdentity } from '../../../mcp/mcp_catalog_identity';
import { mcpServerErrors } from '../../../mcp/mcp_server_errors';
import { MCP_MAX_TOOLS } from './limits';
import { mcpToolName } from './name';
import { mcpPool, type PooledMcpClient } from './pool';
import { mcpTool } from './tool';

/** An enabled server without a tool, and why. */
export interface SilentMcpServer {
	readonly serverId: string;
	readonly serverName: string;
	readonly error?: string;
}

// only: the ids of the tools the run may have, as the settings write them or as a model calls them; the others take no place.
export async function loadMcpTools(
	signal?: AbortSignal,
	only?: readonly string[]
): Promise<{
	tools: Tool[];
	entries: DiscoveredMcpTool[];
	uncataloged: Array<{ serverId: string; serverName: string }>;
	silent: SilentMcpServer[];
	diagnostics: McpDiscoveryDiagnostics;
	close: () => Promise<void>;
}> {
	signal?.throwIfAborted();
	await Promise.race([
		startMcpCatalogBackfill(),
		new Promise<never>((_, reject) => {
			signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
		}),
	]);
	const tools: Tool[] = [];
	const entries: DiscoveredMcpTool[] = [];
	const uncataloged: Array<{ serverId: string; serverName: string }> = [];
	const silent: SilentMcpServer[] = [];
	const held = new Map<string, PooledMcpClient>();
	const servers = Object.entries(getMcpServers()).sort(([left], [right]) => left.localeCompare(right));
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
		if (!listed?.length) {
			const server = { serverId: id, serverName: data.name?.trim() || id };
			const error = listed ? 'The server lists no tools.' : mcpServerErrors.get(mcpCatalogIdentity(data));
			silent.push({ ...server, ...(error ? { error } : {}) });
			if (!listed && data.type === 'http') uncataloged.push(server);
			if (error) diagnostics.failures.push({ serverId: id, phase: 'list' });
			continue;
		}
		const instructions = getMcpInstructions(id);
		let wanted = false;
		for (const [index, listedTool] of listed.entries()) {
			const runtimeName = mcpToolName(id, listedTool.name, usedNames);
			if (only && !only.includes(runtimeName) && !only.includes(`mcp__${id}__${listedTool.name}`)) {
				usedNames.add(runtimeName);
				continue;
			}
			wanted = true;
			if (tools.length >= MCP_MAX_TOOLS) {
				diagnostics.truncated = true;
				diagnostics.rejectedTools += listed.length - index;
				diagnostics.failures.push({ serverId: id, phase: 'limit' });
				break;
			}
			try {
				const built = mcpTool(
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
				const configured = data.defer_loading === false ? { ...built, upfront: true } : built;
				tools.push(configured);
				entries.push({
					tool: configured,
					serverId: id,
					serverName: data.name?.trim() || id,
					...(instructions ? { instructions } : {}),
				});
				usedNames.add(runtimeName);
				diagnostics.loadedTools += 1;
			} catch {
				diagnostics.rejectedTools += 1;
				diagnostics.failures.push({ serverId: id, phase: 'schema', toolName: listedTool.name });
			}
		}
		if (wanted && !entries.some((entry) => entry.serverId === id))
			silent.push({
				serverId: id,
				serverName: data.name?.trim() || id,
				error:
					tools.length >= MCP_MAX_TOOLS
						? `A run takes at most ${MCP_MAX_TOOLS} MCP tools, and other servers use them all.`
						: 'The definitions of its tools are not valid.',
			});
	}

	return {
		tools,
		entries,
		uncataloged,
		silent,
		diagnostics,
		close: async () => {
			if (closed) return;
			closed = true;
			for (const connection of held.values()) mcpPool.release(connection);
			held.clear();
		},
	};
}
