import { pluginsStore } from './plugins_store';
import { pluginSettings } from './plugins_settings';
import { hint } from '../../shared/hint';
import { isSafeStorageAvailable } from '../shared/safe_storage';

// Each saved setting with what its field shows: a secret's last characters, a plain value's dots.
export function configuredPluginSettings(id: string): Record<string, string> {
	const secrets = Object.keys(pluginsStore.get('secrets')?.[id] ?? {});
	const values = secrets.length && isSafeStorageAvailable() ? pluginSettings(id) : {};
	return {
		...Object.fromEntries(Object.keys(pluginsStore.get('settings')[id] ?? {}).map((key) => [key, '••••'])),
		...Object.fromEntries(secrets.map((key) => [key, hint(values[key] ?? '')])),
	};
}
