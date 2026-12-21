import type { SearchSettings } from '../../shared/search_types';
import { loadWebSearches } from '../models';
import { pluginSettings } from '../plugins/plugins_settings';

export function getSearchSettings(): SearchSettings {
	const configured: Record<string, boolean> = {};
	let engineId: string | null = null;
	for (const service of loadWebSearches()) {
		const ready = service.authentication !== 'api-key' || Boolean(pluginSettings(service.provider.id).apiKey?.trim());
		const id = `${service.provider.id}/${service.id}`;
		configured[id] = ready;
		configured[service.provider.id] = ready;
		if (ready && !engineId) engineId = id;
	}
	return { engineId, configured };
}
