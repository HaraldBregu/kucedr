import { Network } from '@kucedr/icons';
import type { PickerGroup } from './Picker';

// The tools of every enabled MCP server that lists some, one group per server, each as mcp__<server id>__<tool name>.
export async function mcpGroups(): Promise<PickerGroup[]> {
	const registry = await window.mcp.registry();
	const listed = await Promise.all(
		registry.servers
			.filter((server) => server.data.enabled !== false)
			.map(async (server) => {
				const listed = await window.mcp.catalog(server.id).catch(() => undefined);
				const tools = listed?.toolDetails ?? listed?.tools.map((name) => ({ name, description: undefined })) ?? [];
				return {
					title: server.data.name || server.id,
					icon: Network,
					items: tools.map((tool) => ({ id: `mcp__${server.id}__${tool.name}`, label: tool.name, description: tool.description })),
				};
			})
	);
	return listed.filter((server) => server.items.length > 0);
}
