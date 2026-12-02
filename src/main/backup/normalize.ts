import cron from 'node-cron';
import type { StorageSyncSettings } from '../../shared/storage_types';
import { normalizeStoragePaths } from '../storage/storage_paths';
import { storageProviderIdentifier } from '../storage/providers/identifier';

export function normalizeStorageSettings(value: unknown): StorageSyncSettings {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error('Invalid storage sync settings.');
	}
	const input = value as Partial<StorageSyncSettings>;
	const syncCronExpression =
		typeof input.syncCronExpression === 'string'
			? input.syncCronExpression.trim().replace(/\s+/g, ' ')
			: '';
	if (typeof input.syncEnabled !== 'boolean') throw new Error('Invalid sync setting.');
	if (!cron.validate(syncCronExpression)) {
		throw new Error('Storage sync schedule must be a valid cron expression.');
	}
	const serviceId = typeof input.serviceId === 'string' ? input.serviceId.trim() : '';
	const selected =
		typeof input.providerId === 'string' ? input.providerId.trim() : input.providerId;
	const providerId =
		selected == null || selected === '' ? undefined : storageProviderIdentifier(selected);
	const maxFileMb = input.maxFileMb ?? 0;
	if (typeof maxFileMb !== 'number' || !Number.isFinite(maxFileMb) || maxFileMb < 0) {
		throw new Error('Maximum file size must be a number of MB, 0 for no limit.');
	}
	const excludePatterns = Array.isArray(input.excludePatterns)
		? input.excludePatterns
				.filter((pattern): pattern is string => typeof pattern === 'string')
				.map((pattern) => pattern.trim())
				.filter(Boolean)
		: [];
	if (excludePatterns.length > 100 || excludePatterns.some((pattern) => pattern.length > 500)) {
		throw new Error('Use at most 100 exclude patterns of up to 500 characters each.');
	}
	for (const pattern of excludePatterns) {
		try {
			new RegExp(pattern);
		} catch {
			throw new Error(`Invalid exclude pattern: ${pattern}`);
		}
	}
	return {
		...(serviceId ? { serviceId } : {}),
		...(providerId ? { providerId } : {}),
		paths: normalizeStoragePaths(input.paths),
		...(input.includeWorkspaces === true ? { includeWorkspaces: true } : {}),
		maxFileMb,
		...(excludePatterns.length ? { excludePatterns } : {}),
		syncEnabled: input.syncEnabled,
		syncCronExpression,
	};
}
