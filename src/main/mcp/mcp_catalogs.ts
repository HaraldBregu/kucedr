import { statSync } from 'node:fs';
import { mcpCatalogStore } from './mcp_catalog_store';
import type { McpToolCatalogSchema } from './mcp_types';

let kept: { stamp: string; catalogs: McpToolCatalogSchema } | undefined;

export function mcpCatalogs(): McpToolCatalogSchema {
	const stat = statSync(mcpCatalogStore.path, { throwIfNoEntry: false });
	const stamp = `${stat?.mtimeMs}:${stat?.size}:${stat?.ino}`;
	if (kept?.stamp !== stamp) kept = { stamp, catalogs: mcpCatalogStore.get('catalogs') };
	return kept.catalogs;
}
