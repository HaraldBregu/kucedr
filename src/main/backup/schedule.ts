import cron, { type ScheduledTask } from 'node-cron';
import { backupPaths } from './paths';
import { isAutoSyncable, runStorageSync } from './run';
import { getStorageSettings } from './store';
import type { StorageSyncLogger } from './types';
import type { StorageOperations } from './operations';

const MISSED_DELAY_MS = 60_000;

let task: ScheduledTask | undefined;
let missed: ReturnType<typeof setTimeout> | undefined;
let syncLogger: StorageSyncLogger | undefined;
let syncOperations: StorageOperations | undefined;

export function startStorageSync(logger: StorageSyncLogger, operations: StorageOperations): void {
	syncLogger = logger;
	syncOperations = operations;
	scheduleAll();
}

export function stopStorageSync(): void {
	clearTimeout(missed);
	task?.destroy();
	task = undefined;
	syncLogger = undefined;
	syncOperations = undefined;
}

export function rescheduleStorageSync(): void {
	if (syncLogger) scheduleAll();
}

export function nextStorageSync(): string | undefined {
	return task?.getNextRun()?.toISOString();
}

function scheduleAll(): void {
	clearTimeout(missed);
	task?.destroy();
	task = undefined;
	const logger = syncLogger;
	const operations = syncOperations;
	if (!logger || !operations) return;
	const storage = getStorageSettings();
	if (!isAutoSyncable(storage)) return;
	if (!cron.validate(storage.syncCronExpression)) {
		logger.error('Storage', 'Invalid sync schedule');
		return;
	}
	logger.info('Storage', `Auto sync scheduled with ${storage.syncCronExpression}`);
	const run = async (): Promise<void> => {
		if (!backupPaths(getStorageSettings()).length) return;
		await runStorageSync(logger, operations);
	};
	task = cron.schedule(storage.syncCronExpression, run, { noOverlap: true });
	task.on('execution:missed', () => {
		clearTimeout(missed);
		missed = setTimeout(() => {
			run().catch((error) => logger.error('Storage', 'Auto sync failed', error));
		}, MISSED_DELAY_MS);
		missed.unref();
	});
}
