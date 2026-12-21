import { openStore } from '../../shared/open_store';
import { settingsLocation } from '../../shared/settings_location';

export interface LinkedSkillFolder {
	id: string;
	name: string;
	directory: string;
}

export const skillSourcesStore = openStore<{ enabled: string[]; folders: LinkedSkillFolder[] }>({
	name: 'skill-sources',
	cwd: settingsLocation(),
	accessPropertiesByDotNotation: false,
	defaults: { enabled: [], folders: [] },
});
