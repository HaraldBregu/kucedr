import { loopback } from '../privacy/loopback';
import { local } from '../shield/local';

export function endpoint(baseUrl: string): 'ok' | 'warn' | 'refuse' {
	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		return 'refuse';
	}
	if (url.protocol === 'https:') return 'ok';
	if (url.protocol !== 'http:') return 'refuse';
	if (loopback(url.hostname)) return 'ok';
	return local(url.hostname) ? 'warn' : 'refuse';
}
