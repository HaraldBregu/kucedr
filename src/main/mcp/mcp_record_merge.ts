import type { McpData } from '../../shared/mcp_types';
import type { McpRecord } from './mcp_types';
import { splitRecord } from './mcp_split_record';

export function mergeMcpRecord(
	id: string,
	data: McpData,
	existing: McpRecord | undefined
): McpRecord {
	const preserveHttpSecrets =
		existing?.type === 'http' &&
		data.type === 'http' &&
		existing.url === data.url &&
		existing.client_id === data.client_id &&
		(!data.token || existing.token === data.token) &&
		(!data.client_secret || existing.client_secret === data.client_secret) &&
		(data.refresh_token === undefined || existing.refresh_token === data.refresh_token);
	const preserveStdioSecrets =
		existing?.type === 'stdio' &&
		data.type === 'stdio' &&
		existing.command === data.command &&
		(existing.cwd ?? '') === (data.cwd ?? '') &&
		JSON.stringify(existing.args ?? []) === JSON.stringify(data.args ?? []);
	const preserveSettings =
		existing?.type === 'http' && data.type === 'http' && existing.url === data.url;
	const clientChanged = data.type === 'http' && data.client_id !== existing?.client_id;

	return {
		...(preserveHttpSecrets || preserveStdioSecrets ? existing : undefined),
		id,
		...(clientChanged
			? {
					...splitRecord({ ...data, id }).data,
					client_id: data.client_id,
					client_secret: data.client_secret,
				}
			: data),
		...(preserveStdioSecrets && {
			env:
				data.env === undefined
					? existing.env
					: Object.fromEntries(
							Object.entries(data.env).map(([key, value]) => [key, value || (existing.env?.[key] ?? '')])
						),
		}),
		...(preserveSettings && {
			settings:
				data.settings === undefined
					? existing.settings
					: Object.fromEntries(
							Object.entries(data.settings).map(([key, value]) => [
								key,
								value || (existing.settings?.[key] ?? ''),
							])
						),
		}),
		...(preserveHttpSecrets && {
			token: (data.token ?? existing.token) || undefined,
			client_secret: (data.client_secret ?? existing.client_secret) || undefined,
			refresh_token: data.refresh_token ?? existing.refresh_token,
		}),
	} as McpRecord;
}
