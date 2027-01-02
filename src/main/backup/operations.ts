import { randomUUID } from 'node:crypto';
import type {
	StorageOperation,
	StorageOperationStatus,
	StorageOperationTrigger,
	StoragePullResult,
	StoragePushResult,
} from '../../shared/storage_types';
import { describeStorageError } from '../storage/storage_error';
import { phrase } from '../phrase';

type StorageTransferResult = StoragePushResult | StoragePullResult;

export interface StorageOperationDependencies {
	backup: () => Promise<StoragePushResult>;
	restore: () => Promise<StoragePullResult>;
	stop: () => void;
	lock: <T>(operation: () => Promise<T>) => Promise<T>;
	preventSuspension: () => () => void;
	lastFailure?: {
		read: () => StorageOperationStatus | undefined;
		write: (status: StorageOperationStatus | undefined) => void;
	};
}

export class StorageOperations {
	private status?: StorageOperationStatus;
	private readonly tasks = new Map<string, Promise<StorageOperationStatus>>();
	private revision = 0;
	private stopping = false;

	constructor(
		private readonly onStatusChanged: (status: StorageOperationStatus) => void,
		private readonly dependencies: StorageOperationDependencies
	) {
		try {
			this.status = dependencies.lastFailure?.read();
			this.revision = this.status?.revision ?? 0;
		} catch (error) {
			void error;
		}
	}

	getStatus(): StorageOperationStatus | undefined {
		return this.status;
	}

	isRunning(): boolean {
		return this.status?.state === 'running';
	}

	backup(trigger: StorageOperationTrigger): StorageOperationStatus {
		return this.start('backup', trigger);
	}

	restore(): StorageOperationStatus {
		return this.start('restore', 'manual');
	}

	stop(): void {
		if (this.status?.state !== 'running' || this.status.operation !== 'backup') return;
		this.stopping = true;
		this.dependencies.stop();
	}

	wait(operationId: string): Promise<StorageOperationStatus | undefined> {
		return this.tasks.get(operationId) ?? Promise.resolve(undefined);
	}

	async settle(): Promise<void> {
		if (this.status?.state !== 'running' || this.status.operation !== 'restore') return;
		await this.tasks.get(this.status.operationId);
	}

	private start(
		operation: StorageOperation,
		trigger: StorageOperationTrigger
	): StorageOperationStatus {
		const current = this.status;
		if (current?.state === 'running') {
			if (current.operation === operation) return current;
			throw new Error(phrase('backupRunning'));
		}

		const status: StorageOperationStatus = {
			operationId: randomUUID(),
			operation,
			trigger,
			state: 'running',
			startedAt: new Date().toISOString(),
			transferred: 0,
			skipped: 0,
			failed: 0,
			revision: ++this.revision,
		};
		this.stopping = false;
		this.publish(status);
		const task = this.execute(status);
		this.tasks.set(status.operationId, task);
		void task.then(
			() => {
				this.tasks.delete(status.operationId);
			},
			() => {
				this.tasks.delete(status.operationId);
			}
		);
		return status;
	}

	private async execute(running: StorageOperationStatus): Promise<StorageOperationStatus> {
		let allowSuspension: (() => void) | undefined;
		try {
			allowSuspension = this.dependencies.preventSuspension();
			const result: StorageTransferResult =
				running.operation === 'backup'
					? await this.dependencies.lock(() =>
							this.stopping
								? Promise.reject(new Error(phrase('backupStopped')))
								: this.dependencies.backup()
						)
					: await this.dependencies.lock(this.dependencies.restore);
			const transferred = 'uploaded' in result ? result.uploaded.length : result.downloaded.length;
			return this.finish(running, result, transferred);
		} catch (error) {
			if (this.stopping) {
				return this.publish({
					...running,
					state: 'stopped',
					finishedAt: new Date().toISOString(),
					revision: ++this.revision,
				});
			}
			return this.publish({
				...running,
				state: 'failed',
				finishedAt: new Date().toISOString(),
				error: describeStorageError(error),
				revision: ++this.revision,
			});
		} finally {
			try {
				allowSuspension?.();
			} catch (error) {
				void error;
			}
		}
	}

	private finish(
		running: StorageOperationStatus,
		result: StorageTransferResult,
		transferred: number
	): StorageOperationStatus {
		const others =
			'others' in result && result.others
				? [...new Set(result.others.map((prefix) => prefix.replace(/(~[0-9a-f]{8})?\/$/, '')))]
				: [];
		return this.publish({
			...running,
			state:
				result.failed.length > 0
					? transferred || result.skipped?.length
						? 'partial'
						: 'failed'
					: 'succeeded',
			finishedAt: new Date().toISOString(),
			transferred,
			skipped: result.skipped?.length ?? 0,
			...('unchanged' in result && result.unchanged ? { unchanged: result.unchanged } : {}),
			failed: result.failed.length,
			...(others.length ? { others } : {}),
			...(result.failed.length ? { error: result.failed[0].error } : {}),
			revision: ++this.revision,
		});
	}

	private publish(status: StorageOperationStatus): StorageOperationStatus {
		this.status = status;
		try {
			if (status.operation === 'backup' && status.state !== 'running' && status.state !== 'stopped')
				this.dependencies.lastFailure?.write(status.state === 'succeeded' ? undefined : status);
		} catch (error) {
			void error;
		}
		try {
			this.onStatusChanged(status);
		} catch (error) {
			void error;
		}
		return status;
	}
}
