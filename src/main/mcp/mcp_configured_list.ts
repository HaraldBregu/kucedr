import type { McpData, McpSettings } from '../../shared/mcp_types';
import { findMcpService } from './manifest';
import { MCP_SECRET_KEYS } from './mcp_secret_keys';
import { getMcpServersState } from './mcp_store_state';
import { hint } from '../../shared/hint';

export function listConfiguredMcpServers(): McpSettings {
	const servers: McpSettings = {};
	for (const record of getMcpServersState()) {
		const { id } = record;
		const data = { ...record } as Record<string, unknown>;
		delete data.id;
		delete data.tokensClientId;
		delete data.hints;
		for (const key of MCP_SECRET_KEYS) delete data[key];
		if (record.type === 'stdio' && record.env)
			data.env = Object.fromEntries(Object.keys(record.env).map((key) => [key, '']));
		if (record.type === 'http' && record.settings) {
			const properties = findMcpService(record.url)?.settings?.inputSchema.properties ?? {};
			data.hints = Object.fromEntries(
				Object.entries(record.settings)
					.filter(([key, value]) => value && !(properties[key] && properties[key].format !== 'password'))
					.map(([key, value]) => [key, hint(value)])
			);
			data.settings = Object.fromEntries(
				Object.entries(record.settings).map(([key, value]) => [
					key,
					properties[key] && properties[key].format !== 'password' ? value : '',
				])
			);
		}
		if (record.type === 'http')
			for (const key of ['token', 'client_secret'] as const)
				if (record[key]) data.hints = { ...(data.hints as object), [key]: hint(record[key]) };
		servers[id] = data as unknown as McpData;
	}
	return servers;
}
