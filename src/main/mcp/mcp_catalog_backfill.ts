import { getMcpServers } from './mcp_store';
import { getMcpToolCatalog } from './mcp_catalog_get';
import { mcpCatalogIdentity } from './mcp_catalog_identity';
import { mcpServerErrors } from './mcp_server_errors';
import { testMcpServer } from './mcp_server_test';

let pending: Promise<void> | undefined;

async function listMissing(): Promise<void> {
	const tried = new Set<string>();
	// Looks again after each round, for a server added while the others were listed.
	for (;;) {
		const missing = Object.entries(getMcpServers()).filter(
			([id, data]) =>
				data.enabled !== false &&
				!tried.has(`${id}:${mcpCatalogIdentity(data)}`) &&
				!getMcpToolCatalog(id) &&
				!mcpServerErrors.has(mcpCatalogIdentity(data))
		);
		if (missing.length === 0) return;
		for (const [id, data] of missing) tried.add(`${id}:${mcpCatalogIdentity(data)}`);
		await Promise.all(missing.map(([id]) => testMcpServer(id)));
	}
}

/** Lists the tools of enabled servers that have none saved; one that failed waits for a change in Settings or a test. */
export function startMcpCatalogBackfill(): Promise<void> {
	pending ??= listMissing().finally(() => {
		pending = undefined;
	});
	return pending;
}
