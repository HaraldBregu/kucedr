import { loopback } from '../privacy/loopback';
import { getResolvedProvider } from '../settings_store';

export function localProvider(providerId: string): boolean {
	const provider = getResolvedProvider(providerId);
	if (!provider) return true;
	const baseURL = provider.baseURL;
	if (!baseURL) return false;
	try {
		return loopback(new URL(baseURL).hostname);
	} catch {
		return false;
	}
}
