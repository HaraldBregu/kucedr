import type { SearchEngineId, SearchSettings } from '../../shared/search_types';
import { loadWebSearches } from '../models';
import { savePluginSettings } from '../plugins/plugins_save_settings';
import { getSearchSettings } from './search_get_settings';
import { getSearchProviders, setSearchProviders } from './search_store';

export function removeSearchEngine(engineId: SearchEngineId): SearchSettings {
	if (!loadWebSearches().some((entry) => entry.provider.id === engineId)) throw new Error('Unknown search service.');
	savePluginSettings(engineId, { apiKey: null });
	setSearchProviders(getSearchProviders().filter((provider) => provider.id !== engineId));
	return getSearchSettings();
}
