import type { Tool } from '../types';
import type { DiscoveredMcpTool } from './run_discovery';

/** The tools of the MCP server a query names by its id, its name or its tool prefix, such as `mcp__docs__*`. */
export function serverTools(
	tools: readonly Tool[],
	entries: ReadonlyMap<string, DiscoveredMcpTool>,
	query: string
): Tool[] {
	const named = query
		.trim()
		.toLocaleLowerCase()
		.replace(/^mcp__/, '')
		.replace(/[_*]+$/, '');
	return tools.filter(
		(tool) =>
			tool.policy?.kind === 'mcp' &&
			[tool.policy.serverId, entries.get(tool.id)?.serverName, tool.id.match(/^mcp__(.+?)__/)?.[1]].some(
				(name) => name?.trim().toLocaleLowerCase() === named
			)
	);
}
