import type { McpData } from '../../shared/mcp_types';
import type { McpRecord } from './mcp_types';
import { splitRecord } from './mcp_split_record';

export function mergeMcpRecord(
	id: string,
	data: McpData,
	existing: McpRecord | undefined
): McpRecord {
	const sameAddress =
		existing?.type === 'http' && data.type === 'http' && existing.url === data.url;
	const registered = existing?.redirect_uris ? existing.client_id : undefined;
	const signedIn = existing?.tokensClientId === existing?.client_id ? existing?.client_id : registered;
	// No client ID keeps the one of a sign-in, a plugin's own included, which a page opened before it does not know or show; an emptied field sends ''. Another address does not know a registered one.
	const clientId =
		data.type !== 'http'
			? undefined
			: sameAddress
				? (data.client_id ?? signedIn) || undefined
				: data.client_id === registered
					? undefined
					: data.client_id || undefined;
	const preserveHttpSecrets =
		sameAddress &&
		existing.client_id === clientId &&
		(!data.token || existing.token === data.token) &&
		(!data.client_secret || existing.client_secret === data.client_secret) &&
		(data.refresh_token === undefined || existing.refresh_token === data.refresh_token);
	const preserveStdioSecrets =
		existing?.type === 'stdio' &&
		data.type === 'stdio' &&
		existing.command === data.command &&
		(existing.cwd ?? '') === (data.cwd ?? '') &&
		JSON.stringify(existing.args ?? []) === JSON.stringify(data.args ?? []);
	const clientChanged = data.type === 'http' && clientId !== existing?.client_id;

	return {
		...(preserveHttpSecrets || preserveStdioSecrets ? existing : undefined),
		id,
		...(clientChanged
			? {
					...splitRecord({ ...data, id }).data,
					client_id: clientId,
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
		...(sameAddress && {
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
			client_id: clientId,
			token: (data.token ?? existing.token) || undefined,
			client_secret: (data.client_secret ?? existing.client_secret) || undefined,
			refresh_token: data.refresh_token ?? existing.refresh_token,
		}),
	} as McpRecord;
}
