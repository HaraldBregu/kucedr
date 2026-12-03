import type { Tool } from '../types';

export function requestTools(
	eligible: Tool[],
	base: Set<string>,
	active: Set<string>,
	referenced: Set<string>,
	searchTool: Tool
): Tool[] {
	return [...eligible, searchTool].map((tool) =>
		!base.has(tool.id) && (!active.has(tool.id) || referenced.has(tool.id))
			? { ...tool, deferred: true }
			: tool
	);
}
