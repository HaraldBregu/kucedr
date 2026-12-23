import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { limitAgentProfileMcpTools } from '../agent/agent_profiles';
import { restrictSettingsFile } from '../shared/restrict_settings_file';
import { getMcpServers } from './mcp_store';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpCatalogStore } from './mcp_catalog_store';
import { mcpToolHash } from './mcp_catalog_tool_hash';
import { phrase } from '../phrase';

export function saveMcpToolCatalog(id: string, tools: Tool[], instructions?: string): void {
	const data = getMcpServers()[id];
	if (!data) throw new Error(phrase('mcpNoServer', { id }));
	const catalogs = mcpCatalogStore.get('catalogs');
	for (const previous of catalogs[id]?.tools ?? []) {
		const tool = tools.find((entry) => entry.name === previous.name);
		if (tool && mcpToolHash(tool) !== mcpToolHash(previous)) limitAgentProfileMcpTools(id, 'ask', tool.name);
	}
	mcpCatalogStore.set('catalogs', {
		...catalogs,
		[id]: {
			identity: mcpCatalogIdentity(data),
			tools,
			...(instructions ? { instructions } : {}),
			permissions: catalogs[id]?.permissions,
			permissionHashes: catalogs[id]?.permissionHashes,
		},
	});
	restrictSettingsFile(mcpCatalogStore.path);
}
