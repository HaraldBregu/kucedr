import path from 'node:path';
import { openStore } from '../../shared/open_store';
import { userDataLocation } from '../../shared/user_data_location';

export const skillSourcesStore = openStore<{ enabled: string[] }>({
	name: 'skill-sources',
	cwd: path.resolve(userDataLocation(), 'settings'),
	accessPropertiesByDotNotation: false,
	defaults: { enabled: [] },
});
