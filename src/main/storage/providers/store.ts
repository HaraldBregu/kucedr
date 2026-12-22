import { randomUUID } from 'node:crypto';
import { safeStorage } from 'electron';
import type Store from 'electron-store';
import type { StorageProvider } from '../../../shared/storage_types';
import { isSafeStorageAvailable } from '../../shared/safe_storage';
import { restrictSettingsFile } from '../../shared/restrict_settings_file';
import { normalizeStorageProvider } from './normalize';
import { storageProviderIdentifier } from './identifier';
import { storageProviderSummary } from './summary';
import type {
	PersistedStorageProvider,
	StorageProvidersState,
	StoredStorageProvider,
} from './types';

export class StorageProviderStore {
	constructor(
		private readonly store: Pick<Store<StorageProvidersState>, 'get' | 'set' | 'path'>,
		private readonly encryption: Pick<
			typeof safeStorage,
			'isEncryptionAvailable' | 'getSelectedStorageBackend' | 'encryptString' | 'decryptString'
		> = safeStorage,
		private readonly platform: NodeJS.Platform = process.platform
	) {}

	list(): StorageProvider[] {
		const storage = this.store.get('storage');
		if (storage.length) this.assertAvailable();
		return storage.map((value) => {
			const provider = this.open(value);
			if (provider) return storageProviderSummary(provider);
			const { encryptedSecretAccessKey: _secret, encryptedPassphrase, ...metadata } = value;
			return {
				...metadata,
				hasSecretAccessKey: false,
				hasPassphrase: Boolean(encryptedPassphrase),
			};
		});
	}

	resolve(id: unknown): StoredStorageProvider {
		if (!id) throw new Error('Select a storage provider for cloud backup.');
		const identifier = storageProviderIdentifier(id);
		const stored = this.store.get('storage').find((entry) => entry.id === identifier);
		if (!stored) throw new Error('The selected storage provider was not found.');
		this.assertAvailable();
		const provider = this.open(stored);
		if (!provider)
			throw new Error(
				'The saved keys of this storage provider could not be opened. Enter them again in its settings.'
			);
		return provider;
	}

	save(value: unknown): StorageProvider {
		const input = normalizeStorageProvider(value);
		this.assertAvailable();
		const storage = [...this.store.get('storage')];
		const index = input.id ? storage.findIndex((entry) => entry.id === input.id) : -1;
		if (input.id && index === -1) throw new Error('Storage provider was not found.');
		const current = index === -1 ? undefined : this.open(storage[index]);
		const secretAccessKey = input.secretAccessKey || current?.secretAccessKey;
		if (!secretAccessKey) throw new Error('Storage secret access key is required.');
		if (!current && storage[index]?.encryptedPassphrase && !input.passphrase && input.passphrase !== null)
			throw new Error('The saved backup passphrase could not be opened. Enter it again, or remove it.');
		const provider: StoredStorageProvider = {
			...input,
			id: input.id ?? randomUUID(),
			secretAccessKey,
			passphrase: input.passphrase === null ? undefined : input.passphrase || current?.passphrase,
		};
		if (index === -1) storage.push(this.seal(provider));
		else storage[index] = this.seal(provider);
		this.write(storage);
		return storageProviderSummary(provider);
	}

	remove(id: unknown): boolean {
		const identifier = storageProviderIdentifier(id);
		const storage = this.store.get('storage');
		if (storage.length) this.assertAvailable();
		const remaining = storage.filter((entry) => entry.id !== identifier);
		if (remaining.length === storage.length) return false;
		this.write(remaining);
		return true;
	}

	private open(value: PersistedStorageProvider): StoredStorageProvider | undefined {
		try {
			const { encryptedSecretAccessKey, encryptedPassphrase, ...metadata } = value;
			const provider = normalizeStorageProvider({
				...metadata,
				secretAccessKey: this.encryption.decryptString(
					Buffer.from(encryptedSecretAccessKey, 'base64')
				),
				passphrase: encryptedPassphrase
					? this.encryption.decryptString(Buffer.from(encryptedPassphrase, 'base64'))
					: undefined,
			});
			if (!provider.id || !provider.secretAccessKey) return undefined;
			return {
				...provider,
				id: provider.id,
				secretAccessKey: provider.secretAccessKey,
				passphrase: provider.passphrase ?? undefined,
			};
		} catch {
			return undefined;
		}
	}

	private seal({
		secretAccessKey,
		passphrase,
		...provider
	}: StoredStorageProvider): PersistedStorageProvider {
		return {
			...provider,
			encryptedSecretAccessKey: this.encryption.encryptString(secretAccessKey).toString('base64'),
			...(passphrase
				? { encryptedPassphrase: this.encryption.encryptString(passphrase).toString('base64') }
				: {}),
		};
	}

	private write(storage: PersistedStorageProvider[]): void {
		this.store.set('storage', storage);
		restrictSettingsFile(this.store.path);
	}

	private assertAvailable(): void {
		if (!isSafeStorageAvailable(this.encryption, this.platform)) {
			throw new Error(
				'Secure operating-system storage is unavailable. Storage credentials cannot be saved or opened.'
			);
		}
	}
}
