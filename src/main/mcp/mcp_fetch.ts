import { createBoundedFetch } from '../shared/bounded_fetch';
import { phrase } from '../phrase';

const MAX_MCP_WIRE_BYTES = 21_000_000;
const refreshes = new Map<string, Promise<Response>>();

export function createMcpFetch(fetchImplementation: typeof fetch = fetch): typeof fetch {
	const boundedFetch = createBoundedFetch(
		MAX_MCP_WIRE_BYTES,
		phrase('mcpWireLimit'),
		fetchImplementation
	);
	return async (input, init): Promise<Response> => {
		const redirect = init?.redirect === 'manual' ? 'manual' : 'error';
		const send = (): Promise<Response> => boundedFetch(input, { ...init, redirect });
		const { body } = init ?? {};
		if (!(body instanceof URLSearchParams) || body.get('grant_type') !== 'refresh_token')
			return send();
		const key = `${input instanceof Request ? input.url : input} ${body.get('refresh_token')}`;
		let refresh = refreshes.get(key);
		if (!refresh) {
			refresh = send();
			refreshes.set(key, refresh);
			const forget = (): boolean => refreshes.delete(key);
			refresh.then(() => setTimeout(forget, 1000).unref(), forget);
		}
		return (await refresh).clone();
	};
}
