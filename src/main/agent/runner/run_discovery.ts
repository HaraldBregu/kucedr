import { z } from 'zod';
import { TOOL_SEARCH_ID } from '../../../shared/agent_tools';
import type { Tool } from '../types';
import { tool } from '../tools/tool';
import { rankTools, toolSearchText } from './rank';
import { serverTools } from './run_server_tools';

export { TOOL_SEARCH_ID };
export const TOOL_SEARCH_DEFAULT_LIMIT = 5;
export const TOOL_SEARCH_CALL_LIMIT = 8;
export const TOOL_SEARCH_RUN_LIMIT = 16;

export interface DiscoveredMcpTool {
	tool: Tool;
	serverId: string;
	serverName: string;
	instructions?: string;
}

interface ToolSearchOptions {
	eligible: Tool[];
	required: Tool[];
	restored?: string[];
	discoveryEnabled?: boolean;
	mcpTools?: DiscoveredMcpTool[];
	filterEligible?: (tools: Tool[]) => Tool[];
}

export interface ToolSearch {
	readonly tool: Tool;
	active(): Tool[];
	eligible(): Tool[];
	replaceEligible(tools: Tool[]): void;
	replaceMcpEntries(entries: DiscoveredMcpTool[]): void;
}

export function createToolSearch(options: ToolSearchOptions): ToolSearch {
	const allowed = (tools: Tool[]) => options.filterEligible?.(tools) ?? tools;
	let eligible = new Map(options.eligible.map((candidate) => [candidate.id, candidate]));
	const required = options.required.filter((candidate) => eligible.has(candidate.id));
	const active = new Map(required.map((candidate) => [candidate.id, candidate]));
	let mcpMetadata = new Map((options.mcpTools ?? []).map((entry) => [entry.tool.id, entry]));
	let selectedCount = 0;

	const searchTool = tool({
		id: TOOL_SEARCH_ID,
		category: 'core',
		name: 'Search tools',
		description:
			'Load tools that are not loaded yet. Query with a listed tool id to load that tool, or with several separated by commas to load them together, with the name or prefix of an MCP server to load its tools, or describe the capability needed. Matching is deterministic; selected tools become available on the next turn. Tools under alreadyLoaded need no search: call them.',
		readOnly: true,
		capability: { effects: ['read'] },
		inputSchema: z.object({
			query: z.string().trim().min(1).max(500).describe('The capability needed for the next step.'),
			limit: z.number().int().min(1).max(TOOL_SEARCH_CALL_LIMIT).default(TOOL_SEARCH_DEFAULT_LIMIT),
		}),
		execute: ({ query, limit }, signal) => {
			const startedAt = Date.now();
			signal?.throwIfAborted();
			const remaining = Math.max(0, TOOL_SEARCH_RUN_LIMIT - selectedCount);
			const ids = new Set(query.replace(/^select:/, '').split(',').map((id) => id.trim()));
			const exact = [...ids].flatMap((id) => eligible.get(id) ?? []);
			const server = serverTools([...eligible.values()], mcpMetadata, query);
			const rank = (candidates: Tool[]): Tool[] =>
				server.length > 0
					? candidates.filter((candidate) => server.includes(candidate))
					: rankTools(
							query,
							candidates.map((candidate) => {
								const mcp = mcpMetadata.get(candidate.id);
								return {
									value: candidate,
									text: `${toolSearchText(candidate)} ${mcp?.serverId ?? ''} ${mcp?.serverName ?? ''} ${mcp?.tool.policy?.kind === 'mcp' ? mcp.tool.policy.toolName : ''}`,
								};
							})
						);
			const loaded = [...active.values()].filter(
				(candidate) => candidate.policy?.kind === 'mcp' && (exact.length === 0 || exact.includes(candidate))
			);
			const alreadyLoaded = (exact.length > 0 ? loaded : rank(loaded)).slice(0, TOOL_SEARCH_CALL_LIMIT);
			const waiting =
				exact.length > 0 ? exact : rank([...eligible.values()].filter((candidate) => !active.has(candidate.id)));
			const selected = exact.length > 0
				? waiting
				: waiting.slice(0, Math.min(server.length > 0 ? TOOL_SEARCH_CALL_LIMIT : limit, remaining));
			for (const candidate of selected) {
				if (!active.has(candidate.id)) selectedCount += 1;
				active.set(candidate.id, candidate);
			}
			return {
				selectedToolIds: selected.map((candidate) => candidate.id),
				...(alreadyLoaded.length > 0
					? { alreadyLoaded: alreadyLoaded.map((candidate) => candidate.id) }
					: {}),
				...(selected.length > 0
					? {}
					: {
							message:
								waiting.length > 0
									? 'This run has loaded as many tools as a search may. Query with the exact id of a listed tool to load it.'
									: alreadyLoaded.length > 0
										? 'Nothing new to load. The tools under alreadyLoaded are in your tool list: call them now.'
										: 'No tool matches. Query with a listed tool id or with other words. When the tools of a service the user named are missing, tell the user instead of reaching it with bash or another way around.',
						}),
				selectedServiceIds: [
					...new Set(selected.flatMap((candidate) => mcpMetadata.get(candidate.id)?.serverId ?? [])),
				],
				selectedCount: selected.length,
				latencyMs: Date.now() - startedAt,
				limitReached: selectedCount >= TOOL_SEARCH_RUN_LIMIT,
			};
		},
	});
	if (options.discoveryEnabled !== false) active.set(searchTool.id, searchTool);
	for (const id of options.restored ?? []) {
		const candidate = eligible.get(id);
		if (candidate && !active.has(id)) active.set(id, candidate);
	}

	return {
		tool: searchTool,
		active: () => [...active.values()],
		eligible: () => [...eligible.values()],
		replaceEligible(tools) {
			eligible = new Map(allowed(tools).map((candidate) => [candidate.id, candidate]));
			for (const id of active.keys()) {
				if (id !== TOOL_SEARCH_ID && !eligible.has(id)) active.delete(id);
				else if (id !== TOOL_SEARCH_ID) active.set(id, eligible.get(id)!);
			}
		},
		replaceMcpEntries(entries) {
			mcpMetadata = new Map(entries.map((entry) => [entry.tool.id, entry]));
		},
	};
}
