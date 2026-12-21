import { timingSafeEqual } from 'node:crypto';
import { HOOK_PATH } from '../../shared/hook';
import { hookDigest } from './tasks_hook_digest';

export interface HookRequest {
	method?: string;
	url?: string;
	host?: string;
	authorization?: string;
}

export interface HookVerdict {
	status: number;
	id?: string;
}

export function hookAccept(
	request: HookRequest,
	port: number | undefined,
	tokens: ReadonlyMap<string, Buffer>
): HookVerdict {
	const host = request.host?.toLowerCase();
	if (port === undefined || (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`))
		return { status: 404 };
	const path = (request.url ?? '').split('?')[0]!;
	const id = path.startsWith(HOOK_PATH) ? path.slice(HOOK_PATH.length) : '';
	if (request.method !== 'POST' || !tokens.has(id)) return { status: 404 };
	const given = /^Bearer (\S+)$/.exec(request.authorization ?? '')?.[1];
	if (!given || !timingSafeEqual(hookDigest(given), tokens.get(id)!)) return { status: 401 };
	return { status: 200, id };
}
