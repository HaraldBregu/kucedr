import { pluginsStore } from './plugins_store';
import { safeStorage } from 'electron';

export function pluginSettings(id: string): Record<string, string> {
	const values = { ...(pluginsStore.get('settings')[id] ?? {}) };
	const secrets = pluginsStore.get('secrets')?.[id] ?? {};
	for (const [key, value] of Object.entries(secrets)) {
		try {
			values[key] = safeStorage.decryptString(Buffer.from(value, 'base64'));
		} catch {
			delete values[key];
		}
	}
	return values;
}
