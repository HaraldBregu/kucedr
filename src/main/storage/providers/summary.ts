import type { StorageProvider } from '../../../shared/storage_types';
import type { StoredStorageProvider } from './types';
import { hint } from '../../../shared/hint';

export function storageProviderSummary(provider: StoredStorageProvider): StorageProvider {
	const { secretAccessKey, passphrase, ...metadata } = provider;
	return {
		...metadata,
		hasSecretAccessKey: Boolean(secretAccessKey),
		...(secretAccessKey ? { secretHint: hint(secretAccessKey) } : {}),
		hasPassphrase: Boolean(passphrase),
	};
}
