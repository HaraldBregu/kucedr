export interface StorageProvider {
	id: string;
	name: string;
	endpoint: string;
	region: string;
	bucket: string;
	accessKeyId: string;
	forcePathStyle: boolean;
	hasSecretAccessKey: boolean;
	secretHint?: string;
	hasPassphrase: boolean;
}

export type StorageProviderInput = Omit<
	StorageProvider,
	'id' | 'hasSecretAccessKey' | 'secretHint' | 'hasPassphrase'
> & {
	id?: string;
	secretAccessKey?: string;
	passphrase?: string | null;
};

/** The most folders a user may select for backup; workspace folders included by the switch do not count. */
export const STORAGE_MAX_FOLDERS = 32;

export interface StorageSyncSettings {
	/** Name of the STORAGE script that runs backups, e.g. `backup-s3`. */
	serviceId?: string;
	providerId?: string;
	paths: string[];
	/** Also back up the folder of every workspace other than Personal. */
	includeWorkspaces?: boolean;
	maxFileMb?: number;
	excludePatterns?: string[];
	syncEnabled: boolean;
	syncCronExpression: string;
}

export interface StorageSyncFolder {
	key: 'agent' | 'sessions' | 'library' | 'skills';
	path: string;
}

export interface StorageConflict {
	workspaceId: string;
	fileId: string;
	versionId: string;
	path: string | null;
	kind: 'content' | 'rename' | 'tombstone' | 'restore';
}

export interface StorageObjectInfo {
	key: string;
	size: number;
	lastModified: string | undefined;
}

export interface StoragePushFailure {
	path: string;
	error: string;
}

export interface StoragePushResult {
	uploaded: string[];
	skipped?: string[];
	unchanged?: number;
	failed: StoragePushFailure[];
}

export interface StoragePullResult {
	downloaded: string[];
	skipped: string[];
	failed: StoragePushFailure[];
	others?: string[];
}

export type StorageOperation = 'backup' | 'restore';
export type StorageOperationTrigger = 'manual' | 'scheduled';
export type StorageOperationState = 'running' | 'succeeded' | 'partial' | 'failed' | 'stopped';

export interface StorageOperationStatus {
	operationId: string;
	operation: StorageOperation;
	trigger: StorageOperationTrigger;
	state: StorageOperationState;
	startedAt: string;
	finishedAt?: string;
	transferred: number;
	skipped: number;
	unchanged?: number;
	failed: number;
	others?: string[];
	error?: string;
	revision: number;
}
