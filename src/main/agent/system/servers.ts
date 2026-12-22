import type { Tool } from '../types';
import type { SilentMcpServer } from '../tools/mcp/loader';
import { untrustedError } from '../runner/untrusted_error';

export const SERVERS_SECTION = '## MCP servers';
const MAX_INSTRUCTIONS = 4_096;

/** Says which MCP servers are on, whether their tools can be called at once, and which cannot be used and why. */
export function serversPrompt(
	known: readonly Tool[],
	usable: ReadonlySet<string>,
	active: ReadonlySet<string>,
	names: ReadonlyMap<string, string>,
	silent: readonly SilentMcpServer[],
	instructions: ReadonlyMap<string, string> = new Map()
): string {
	const servers = new Map<string, Tool[]>();
	for (const tool of known)
		if (tool.policy?.kind === 'mcp')
			servers.set(tool.policy.serverId, [...(servers.get(tool.policy.serverId) ?? []), tool]);
	if (servers.size === 0 && silent.length === 0) return '';

	const label = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, 80);
	let prompt = `${SERVERS_SECTION}\nThese servers are on. For what one covers, use its tools, not bash or another way around, unless the user asks for that. When its tools are missing or fail, tell the user what went wrong.`;
	for (const [id, all] of servers) {
		const own = all.filter((tool) => usable.has(tool.id));
		const prefix = all[0].id.match(/^mcp__.+?__/)?.[0] ?? all[0].id;
		const loaded = own.filter((tool) => active.has(tool.id)).length;
		prompt += `\n- ${label(names.get(id) ?? id)} (\`${prefix}*\`): ${
			own.length === 0
				? "its tools need the user's approval or are turned off, so this run cannot use them."
				: `${own.length} tool${own.length === 1 ? '' : 's'}, ${
						loaded === own.length
							? 'in your tool list. Call them directly, without `tool_search`.'
							: `${loaded} in your tool list. Call \`tool_search\` with \`${prefix}*\` to load more.`
					}`
		}`;
	}
	for (const { serverId, serverName, error } of silent)
		prompt += `\n- ${label(serverName)} (\`${serverId}\`): no tools in this run.${
			error ? ` The reason: ${untrustedError(error)}` : ''
		} The user can test it in Settings › MCP servers.`;
	const notes = [...instructions].filter(([id]) => servers.get(id)?.some((tool) => usable.has(tool.id)));
	if (notes.length > 0) prompt += '\n\n## MCP server notes\nWhat each server says about its tools.';
	for (const [id, text] of notes) prompt += `\n- ${label(names.get(id) ?? id)}: ${untrustedError(text, MAX_INSTRUCTIONS)}`;
	return prompt;
}
