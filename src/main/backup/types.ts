export { DEFAULT_SYNC_CRON_EXPRESSION } from '../../shared/schedule';

export interface StorageSyncLogger {
	info(source: string, message: string, data?: unknown): void;
	error(source: string, message: string, data?: unknown): void;
}
