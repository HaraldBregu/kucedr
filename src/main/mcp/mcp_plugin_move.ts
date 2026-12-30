import { resolveMcpEndpoint } from './endpoint';
import { clearMcpToolCatalog } from './mcp_catalog_clear';
import { pluginMcpAddresses } from './mcp_plugin_addresses';
import { upsertMcpServer } from './mcp_server_upsert';
import { getMcpServersState, setMcpServersState } from './mcp_store_state';

/**
 * Points the saved remote servers of an updated plugin at their new addresses, where they still had the old one.
 * The sign-in goes along on the same host only; another host gets none, and its tools ask.
 */
export function movePluginMcpServers(before: ReadonlyMap<string, string | undefined>, directory: string): void {
	const after = pluginMcpAddresses(directory);
	for (const record of getMcpServersState()) {
		const old = before.get(record.id);
		const next = after.get(record.id);
		if (record.type !== 'http' || !old || !next || !URL.canParse(record.url)) continue;
		const tenant = /\/agents\/tenants\/([^/]+)\//.exec(record.url)?.[1];
		const href = (url: string): string | undefined => {
			const filled = resolveMcpEndpoint(tenant ? url.replace(/\{tenantId\}|%7BtenantId%7D/i, tenant) : url);
			return URL.canParse(filled) ? new URL(filled).href : undefined;
		};
		const current = new URL(record.url);
		const url = href(next);
		if (!url || /\{|%7B/i.test(url) || href(old) !== current.href || url === current.href) continue;
		if (new URL(url).origin === current.origin) {
			setMcpServersState(
				getMcpServersState().map((entry) => (entry.id === record.id ? { ...record, url } : entry))
			);
			clearMcpToolCatalog(record.id, true);
		} else {
			const { name, enabled, defer_loading, created_at } = record;
			const require_approval = record.require_approval === 'always' ? 'always' : undefined;
			upsertMcpServer(record.id, { type: 'http', name, url, enabled, defer_loading, created_at, require_approval });
		}
	}
}
