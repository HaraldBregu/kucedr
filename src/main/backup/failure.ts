import type { StorageOperationStatus } from '../../shared/storage_types';
import { openStore } from '../shared/open_store';
import { storageLocation } from '../storage/local/paths';

interface BackupFailure {
	status?: StorageOperationStatus;
}

let store: ReturnType<typeof openStore<BackupFailure>> | undefined;

function open(): ReturnType<typeof openStore<BackupFailure>> {
	store ??= openStore<BackupFailure>({
		name: 'backup-status',
		cwd: storageLocation(),
		defaults: {},
	});
	return store;
}

export function readBackupFailure(): StorageOperationStatus | undefined {
	return open().get('status');
}

export function writeBackupFailure(status: StorageOperationStatus | undefined): void {
	if (status) open().set('status', status);
	else open().delete('status');
}
