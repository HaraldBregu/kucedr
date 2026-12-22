import type { Tool } from '../types';
import { TOOL_SEARCH_ID } from '../../../shared/agent_tools';
import { toolCategoryRegistry } from '../tools/category';
import { requiresExplicitRequest } from './explicit';

function summary(description: string | undefined): string {
	const text = (description ?? '').replace(/\s+/g, ' ').trim();
	return text.match(/^.+?(?<!\b(?:e\.g|i\.e|etc|vs))[.!?](?=\s|$)/)?.[0] ?? text;
}

export function addToolsPrompt(
	prompt: string,
	loadedTools: readonly Tool[],
	listedTools: readonly Tool[] = loadedTools
): string {
	const listed = new Set(listedTools.map((tool) => tool.id));
	const asked = loadedTools.filter((tool) => !listed.has(tool.id) && requiresExplicitRequest(tool));
	if (listed.size === 0 && asked.length === 0) return prompt;

	prompt += '\n\n## Tools';
	if (asked.length > 0)
		prompt += `\nUse these only when the user asks for what they do: ${asked.map((tool) => `\`${tool.id}\``).join(', ')}.`;
	if (listed.size === 0) return prompt;
	if (loadedTools.some((tool) => tool.id === TOOL_SEARCH_ID))
		prompt +=
			'\nThe tools in your tool list can be called directly. These tools are available but not loaded. To use one, call `tool_search` with its id as the query, with several ids separated by commas, or with the prefix of an MCP server for its tools; they become callable on the next turn. Calling a tool that is not loaded fails.';
	const order = Object.keys(toolCategoryRegistry);
	const servers = new Map<string, string[]>();
	for (const tool of listedTools.toSorted(
		(a, b) => order.indexOf(a.category) - order.indexOf(b.category)
	)) {
		const mcp = tool.id.match(/^(mcp__.+?__)(.+)$/);
		if (mcp) {
			servers.set(mcp[1], [...(servers.get(mcp[1]) ?? []), mcp[2]]);
			continue;
		}
		const description = summary(tool.description);
		const restriction = requiresExplicitRequest(tool) ? ' _(Explicit user request only.)_' : '';
		prompt += `\n- \`${tool.id}\`${description ? `: ${description}` : ''}${restriction}`;
	}
	for (const [prefix, names] of servers) prompt += `\n- \`${prefix}*\`: ${names.join(', ')}`;

	return prompt;
}
