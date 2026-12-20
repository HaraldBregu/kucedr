import { openStore } from '../../shared/open_store';
import { settingsLocation } from '../../shared/settings_location';

export const skillSourcesStore = openStore<{ enabled: string[] }>({
	name: 'skill-sources',
	cwd: settingsLocation(),
	accessPropertiesByDotNotation: false,
	defaults: { enabled: [] },
});
