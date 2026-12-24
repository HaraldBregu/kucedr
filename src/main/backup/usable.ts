import type { StorageSyncSettings } from '../../shared/storage_types';
import { normalizeStorageSettings } from './normalize';

export function usableSettings(saved: StorageSyncSettings, defaults: StorageSyncSettings): StorageSyncSettings {
	const valid = (key: string, value: unknown): boolean => {
		try {
			return Boolean(normalizeStorageSettings({ ...defaults, [key]: value }));
		} catch {
			return false;
		}
	};
	const kept = Object.entries(saved)
		.map(([key, value]) => [key, Array.isArray(value) ? value.filter((entry) => valid(key, [entry])) : value] as const)
		.filter(([key, value]) => valid(key, value));
	return { ...defaults, ...Object.fromEntries(kept) };
}
