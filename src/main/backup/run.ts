import type { StorageSyncSettings } from '../../shared/storage_types';
import type { StorageOperations } from './operations';
import type { StorageSyncLogger } from './types';
import { phrase } from '../phrase';

export function isAutoSyncable(storage: StorageSyncSettings): boolean {
	return (
		Boolean(storage.serviceId && storage.providerId) &&
		(storage.paths.length > 0 || storage.includeWorkspaces === true) &&
		storage.syncEnabled
	);
}

export async function runStorageSync(
	logger: StorageSyncLogger,
	operations: StorageOperations
): Promise<void> {
	try {
		const started = operations.backup('scheduled');
		if (started.trigger !== 'scheduled') {
			logger.info('Storage', 'Auto sync skipped; backup already running');
			return;
		}
		logger.info('Storage', 'Auto sync started');
		const result = await operations.wait(started.operationId);
		if (!result) throw new Error(phrase('backupStatusLost'));
		if (result.state === 'stopped') {
			logger.info('Storage', 'Auto sync stopped');
			return;
		}
		if (result.state === 'failed') {
			logger.error(
				'Storage',
				'Auto sync failed',
				new Error(result.error ?? 'Cloud backup failed.')
			);
			return;
		}
		const unchangedSuffix = result.unchanged ? `, ${result.unchanged} unchanged` : '';
		const uploaded = `Auto sync uploaded ${result.transferred} file(s)${unchangedSuffix}`;
		if (result.failed) {
			logger.error(
				'Storage',
				`${uploaded}, ${result.failed} failed`,
				new Error(result.error ?? 'Cloud backup failed.')
			);
			return;
		}
		logger.info('Storage', uploaded);
	} catch (error) {
		logger.error('Storage', 'Auto sync failed', error);
	}
}
