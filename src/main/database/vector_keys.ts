import path from 'node:path';
import { safeStorage } from 'electron';
import { disabledPlugins } from '../plugins/plugins_disabled';
import { pluginSettings } from '../plugins/plugins_settings';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import { phrase } from '../phrase';

const store = openStore<{ keys: Record<string, string> }>({
	name: 'vector',
	cwd: path.resolve(userDataLocation(), 'providers'),
	accessPropertiesByDotNotation: false,
	defaults: { keys: {} },
});


export const vectorKeysPath = store.path;
/** The decrypted API key saved on a VECTOR script's page; the bundled Pinecone script falls back to the Pinecone plugin's. */
export function vectorScriptKey(name: string): string | undefined {
	const encrypted = store.get('keys')[name];
	if (!encrypted)
		return name === 'vector-db' && !disabledPlugins().has('pinecone')
			? pluginSettings('pinecone').apiKey
			: undefined;
	if (!isSafeStorageAvailable()) throw new Error(phrase('secureStorage'));
	return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
}

export function saveVectorScriptKey(name: string, apiKey: string): void {
	if (!isSafeStorageAvailable()) throw new Error(phrase('secureStorage'));
	store.set('keys', {
		...store.get('keys'),
		[name]: safeStorage.encryptString(apiKey).toString('base64'),
	});
}

export function deleteVectorScriptKeys(names: readonly string[]): void {
	store.set('keys', Object.fromEntries(Object.entries(store.get('keys')).filter(([name]) => !names.includes(name))));
}
