import { AUTH_CALLBACK_URL } from '../../shared/schemes';

const callback = new URL(AUTH_CALLBACK_URL);

export function isAuthCallback(url: URL): boolean {
	return url.protocol === callback.protocol && url.hostname === callback.hostname && url.pathname === callback.pathname;
}
