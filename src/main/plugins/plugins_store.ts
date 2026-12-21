import { openStore } from '../shared/open_store';
import { pluginsRoot } from './plugins_root';

export const pluginsStore = openStore<{
	disabled: string[];
	enabled: string[];
	settings: Record<string, Record<string, string>>;
	secrets: Record<string, Record<string, string>>;
	capabilities: Record<string, string[]>;
	scriptSettings: Record<string, Record<string, string>>;
}>({
	name: 'settings',
	cwd: pluginsRoot(),
	accessPropertiesByDotNotation: false,
	defaults: { disabled: [], enabled: [], settings: {}, secrets: {}, capabilities: {}, scriptSettings: {} },
});
