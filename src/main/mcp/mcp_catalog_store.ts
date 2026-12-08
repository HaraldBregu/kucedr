import path from 'node:path';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import { restrictSettingsFile } from '../shared/restrict_settings_file';
import type { McpToolCatalogSchema } from './mcp_types';

export const mcpCatalogStore = openStore<{ catalogs: McpToolCatalogSchema }>({
	name: 'tools',
	cwd: path.resolve(userDataLocation(), 'mcp'),
	accessPropertiesByDotNotation: false,
	defaults: { catalogs: {} },
});

restrictSettingsFile(mcpCatalogStore.path);
