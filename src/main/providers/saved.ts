import type { SavedProvider, StoredProvider } from '../../shared/provider_types';
import { hint } from '../../shared/hint';

export function savedProvider({ id, name, baseUrl, apiKey }: StoredProvider): SavedProvider {
	return { id, name, baseUrl, saved: Boolean(apiKey), ...(apiKey ? { hint: hint(apiKey) } : {}) };
}
