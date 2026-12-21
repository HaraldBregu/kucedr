import { openStore } from '../shared/open_store';
import { appsRoot } from './app_root';

export const debugAppsStore = openStore<{ paths: string[] }>({
	name: 'debug',
	cwd: appsRoot(),
	accessPropertiesByDotNotation: false,
	defaults: { paths: [] },
});
