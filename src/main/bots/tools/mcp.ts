import { mcpToolName } from '../../agent/tools/mcp/name';
import { getMcpServers, getMcpToolCatalog } from '../../mcp';

export function mcpIds(ids: readonly string[], kept: readonly string[] = []): string[] {
	const called = new Set<string>();
	const known = new Map<string, string>();
	for (const server of Object.keys(getMcpServers()).sort((left, right) => left.localeCompare(right)))
		for (const { name } of getMcpToolCatalog(server) ?? []) {
			const id = `mcp__${server}__${name}`;
			const own = mcpToolName(server, name, called);
			called.add(own);
			known.set(own, id).set(id, id);
		}
	const unknown = ids.filter((id) => !known.has(id) && !kept.includes(id));
	if (unknown.length) throw new Error(`No MCP tool has the id ${unknown.map((id) => `"${id}"`).join(', ')}. Give the ids from your own tool list.`);
	return ids.map((id) => known.get(id) ?? id);
}
