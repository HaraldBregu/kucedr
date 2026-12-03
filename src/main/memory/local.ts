import { loopback } from '../privacy/loopback';
import { getResolvedProvider } from '../settings_store';

export function localProvider(providerId: string): boolean {
	const baseURL = getResolvedProvider(providerId)?.baseURL;
	if (!baseURL) return false;
	try {
		return loopback(new URL(baseURL).hostname);
	} catch {
		return false;
	}
}
