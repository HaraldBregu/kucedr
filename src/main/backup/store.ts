import { readFileSync } from 'node:fs';
import path from 'node:path';
import { openStore } from '../shared/open_store';
import type { StorageSyncSettings } from '../../shared/storage_types';
import { restrictSettingsFile } from '../shared/restrict_settings_file';
import { storageLocation } from '../storage/local/paths';
import { isProtectedStoragePath } from '../storage/storage_protected';
import { normalizeStorageSettings } from './normalize';
import { usableSettings } from './usable';
import { pluginScripts } from '../plugins';
import { storageProviders } from '../storage/providers';
import { DEFAULT_SYNC_CRON_EXPRESSION } from './types';
import { isValidJson } from './valid';
import { phrase } from '../phrase';

const defaults: StorageSyncSettings = {
	paths: [],
	syncEnabled: false,
	syncCronExpression: DEFAULT_SYNC_CRON_EXPRESSION,
};

const settled = isValidJson(path.join(storageLocation(), 'settings.json'));
const store = openStore<StorageSyncSettings>({
	name: 'settings',
	cwd: storageLocation(),
	accessPropertiesByDotNotation: false,
	defaults,
	clearInvalidConfig: false,
});

export const storageSettingsStorePath = store.path;

export function migrateStorageSettings(legacy: unknown): void {
	if (legacy === undefined) return;
	if (!settled) {
		if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) {
			throw new Error('Invalid legacy storage settings.');
		}
		const migrated = normalizeStorageSettings(unprotected({ ...defaults, ...(legacy as object) }));
		store.store = migrated;
		restrictSettingsFile(store.path);
		const installed = normalizeStorageSettings(JSON.parse(readFileSync(store.path, 'utf8')));
		if (JSON.stringify(installed) !== JSON.stringify(migrated)) {
			throw new Error('Storage settings migration could not be verified.');
		}
	}
	getStorageSettings();
}

export function getStorageSettings(): StorageSyncSettings {
	const saved = unprotected(store.store);
	try {
		return normalizeStorageSettings(saved);
	} catch (error) {
		console.warn('[Storage] A saved backup setting is not valid; backup runs on no schedule until the settings are saved again.', error);
		return normalizeStorageSettings({ ...usableSettings(saved, defaults), syncEnabled: false });
	}
}

function unprotected(settings: StorageSyncSettings): StorageSyncSettings {
	if (!Array.isArray(settings.paths)) return settings;
	return {
		...settings,
		paths: settings.paths.filter((entry) => typeof entry === 'string' && !isProtectedStoragePath(entry)),
	};
}

export function saveStorageSettings(settings: StorageSyncSettings): StorageSyncSettings {
	const saved = normalizeStorageSettings(settings);
	if (
		saved.serviceId &&
		!pluginScripts('STORAGE').some((script) => script.name === saved.serviceId)
	)
		throw new Error(phrase('backupServiceMissing'));
	if (saved.providerId || saved.syncEnabled) storageProviders.resolve(saved.providerId);
	store.store = saved;
	restrictSettingsFile(store.path);
	return saved;
}
