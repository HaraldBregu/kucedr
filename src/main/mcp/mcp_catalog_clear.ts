import { limitAgentProfileMcpTools } from '../agent/agent_profiles';
import { restrictSettingsFile } from '../shared/restrict_settings_file';
import { mcpCatalogStore } from './mcp_catalog_store';

/** Forgets a server's tools; with `keepLimits`, for a changed connection, the tools the user set to Deny or Ask stay so. */
export function clearMcpToolCatalog(id: string, keepLimits = false): void {
	limitAgentProfileMcpTools(id, 'ask');
	const catalogs = { ...mcpCatalogStore.get('catalogs') };
	if (!(id in catalogs)) return;
	const limits = Object.entries(catalogs[id].permissions ?? {}).filter(([, permission]) => permission !== 'allow');
	delete catalogs[id];
	if (keepLimits && limits.length > 0)
		catalogs[id] = { identity: '', tools: [], permissions: Object.fromEntries(limits) };
	mcpCatalogStore.set('catalogs', catalogs);
	restrictSettingsFile(mcpCatalogStore.path);
}
