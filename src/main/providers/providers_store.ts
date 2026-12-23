import { createDecipheriv } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import type {
	EnabledPluginProviders,
	PluginProviderKind,
	ProviderCredentialKind,
	StoredProvider,
} from '../../shared/provider_types';
import type { PersistedStorageProvider } from '../storage/providers/types';
import type { ProvidersStoreState } from './providers_types';
import { openProvider } from './open';
import { persistedProviders } from './persisted';
import { restrictProviderPermissions } from './restrict';
import { sealProvider } from './seal';
import { settingsLocation } from '../shared/settings_location';

const defaults: ProvidersStoreState = {
	models: [],
	databases: [],
	search_engines: [],
	storage: [],
	enabledPlugins: { database: [], storage: [] },
};

export const providersStore = openStore<ProvidersStoreState>({
	name: 'settings',
	cwd: path.resolve(userDataLocation(), 'providers'),
	accessPropertiesByDotNotation: false,
	defaults,
	deserialize: JSON.parse,
});

export const providersStorePath = providersStore.path;

export function getEnabledPluginProviders(): EnabledPluginProviders {
	const saved = providersStore.get('enabledPlugins');
	return {
		database: Array.isArray(saved?.database)
			? saved.database.filter((id): id is string => typeof id === 'string')
			: [],
		storage: Array.isArray(saved?.storage)
			? saved.storage.filter((id): id is string => typeof id === 'string')
			: [],
	};
}

export function setPluginProviderEnabled(
	kind: PluginProviderKind,
	id: string,
	enabled: boolean
): EnabledPluginProviders {
	const current = getEnabledPluginProviders();
	const values = new Set(current[kind]);
	if (enabled) values.add(id);
	else values.delete(id);
	const next = { ...current, [kind]: [...values] };
	providersStore.set('enabledPlugins', next);
	return next;
}

migrateStorageProviders();
migrateLegacyProviders();

export function getModelProvidersState(): StoredProvider[] {
	return section('models');
}

export function setModelProvidersState(value: StoredProvider[]): void {
	setSection('models', value);
}

export function getDatabaseProvidersState(): StoredProvider[] {
	return section('databases');
}

export function setDatabaseProvidersState(value: StoredProvider[]): void {
	setSection('databases', value);
}

export function getSearchEngines(): StoredProvider[] {
	return section('search_engines');
}

export function setSearchEngines(value: StoredProvider[]): void {
	setSection('search_engines', value);
}

function setSection(kind: ProviderCredentialKind, value: StoredProvider[]): void {
	writeSection(kind, value.filter(isStoredProvider));
}

function section(kind: ProviderCredentialKind): StoredProvider[] {
	const saved = persistedProviders(providersStore.get(kind));
	const providers = saved.map(openProvider);
	if (saved.some((provider) => typeof provider.apiKey === 'string') && isSafeStorageAvailable()) {
		try {
			writeSection(kind, providers);
		} catch {
			// Sealing old keys is best effort; they stay readable as saved.
		}
	}
	return providers;
}

function writeSection(kind: ProviderCredentialKind, value: StoredProvider[]): void {
	const saved = new Map(
		persistedProviders(providersStore.get(kind)).map((provider) => [provider.id, provider])
	);
	providersStore.set(
		kind,
		value.map((provider) => sealProvider(provider, saved.get(provider.id)))
	);
	if (typeof providersStore.path === 'string') {
		restrictProviderPermissions(path.dirname(providersStore.path), providersStore.path);
	}
}

function migrateStorageProviders(): void {
	const state = providersStore.store as ProvidersStoreState & {
		storage?: unknown;
		encryptedProviders?: unknown;
		storageProviders?: unknown;
	};
	const encrypted = [state.storage, state.storageProviders, state.encryptedProviders].find(
		(value): value is string => typeof value === 'string'
	);
	if (encrypted && isSafeStorageAvailable()) {
		try {
			const storage = JSON.parse(
				safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
			) as Array<Record<string, unknown>>;
			if (!Array.isArray(storage)) return;
			const { encryptedProviders: _encryptedProviders, storageProviders: _storageProviders, ...providers } =
				state;
			providersStore.store = {
				...providers,
				storage: storage.map(
					({ secretAccessKey, ...provider }) =>
						({
							...provider,
							encryptedSecretAccessKey:
								typeof secretAccessKey === 'string'
									? safeStorage.encryptString(secretAccessKey).toString('base64')
									: '',
						}) as PersistedStorageProvider
				),
			};
		} catch {
			// Ignore an unreadable store and fall through to legacy migration.
		}
	}
	const legacyPath = path.join(settingsLocation(), 'storage.json');
	if (
		!existsSync(legacyPath) ||
		providersStore.get('storage').length > 0 ||
		!isSafeStorageAvailable()
	)
		return;
	try {
		const legacy = JSON.parse(readFileSync(legacyPath, 'utf8')) as { encryptedProviders?: unknown };
		if (typeof legacy.encryptedProviders !== 'string' || !legacy.encryptedProviders) return;
		const storage = JSON.parse(
			safeStorage.decryptString(Buffer.from(legacy.encryptedProviders, 'base64'))
		) as Array<Record<string, unknown>>;
		if (!Array.isArray(storage)) return;
		providersStore.set(
			'storage',
			storage.map(
				({ secretAccessKey, ...provider }) =>
					({
						...provider,
						encryptedSecretAccessKey:
							typeof secretAccessKey === 'string'
								? safeStorage.encryptString(secretAccessKey).toString('base64')
								: '',
					}) as PersistedStorageProvider
			)
		);
		if (typeof providersStore.path === 'string') {
			restrictProviderPermissions(path.dirname(providersStore.path), providersStore.path);
		}
		unlinkSync(legacyPath);
	} catch {
		// Legacy cleanup is best effort.
	}
}

function migrateLegacyProviders(): void {
	const legacyPath = path.join(settingsLocation(), 'provider-vault.json');
	if (!existsSync(legacyPath) || !safeStorage.isEncryptionAvailable()) return;
	try {
		const legacy = JSON.parse(readFileSync(legacyPath, 'utf8')) as Record<string, unknown>;
		const protectedKey = legacy.protectedKey;
		const records = legacy.records;
		if (typeof protectedKey !== 'string' || !records || typeof records !== 'object') return;
		const key = Buffer.from(
			safeStorage.decryptString(Buffer.from(protectedKey, 'base64')),
			'base64'
		);
		if (key.byteLength !== 32) return;
		try {
			const providers = new Map<ProviderCredentialKind, Map<string, StoredProvider>>(
				(['models', 'databases', 'search_engines'] as const).map((kind) => [
					kind,
					new Map(section(kind).map((provider) => [provider.id, provider])),
				])
			);
			let complete = true;
			for (const record of Object.values(records)) {
				const provider = openLegacyProvider(record, key);
				if (provider) providers.get(provider.kind)?.set(provider.value.id, provider.value);
				else if (
					!record ||
					typeof record !== 'object' ||
					!(record as Record<string, unknown>).tombstoneAt
				)
					complete = false;
			}
			for (const [kind, values] of providers) writeSection(kind, [...values.values()]);
			if (complete) unlinkSync(legacyPath);
		} finally {
			key.fill(0);
		}
	} catch {
		// Legacy migration is best effort.
	}
}

function openLegacyProvider(
	record: unknown,
	key: Buffer
): { kind: ProviderCredentialKind; value: StoredProvider } | undefined {
	if (!record || typeof record !== 'object') return undefined;
	const value = record as Record<string, unknown>;
	const kind = value.kind;
	const providerId = value.providerId;
	const vaultId = value.vaultId;
	const schemaVersion = value.schemaVersion;
	if (
		value.tombstoneAt ||
		(kind !== 'models' && kind !== 'databases' && kind !== 'search_engines') ||
		typeof providerId !== 'string' ||
		typeof vaultId !== 'string' ||
		typeof schemaVersion !== 'number' ||
		typeof value.ciphertext !== 'string' ||
		typeof value.nonce !== 'string' ||
		typeof value.tag !== 'string'
	)
		return undefined;
	try {
		const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.nonce, 'base64'));
		decipher.setAAD(
			Buffer.from(JSON.stringify([vaultId, kind, providerId, schemaVersion]), 'utf8')
		);
		decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
		const opened = JSON.parse(
			Buffer.concat([
				decipher.update(Buffer.from(value.ciphertext, 'base64')),
				decipher.final(),
			]).toString('utf8')
		) as Omit<StoredProvider, 'id'>;
		if (
			typeof opened.name !== 'string' ||
			typeof opened.apiKey !== 'string' ||
			typeof opened.baseUrl !== 'string'
		)
			return undefined;
		return { kind, value: { id: providerId, ...opened } };
	} catch {
		return undefined;
	}
}

function isStoredProvider(value: unknown): value is StoredProvider {
	if (typeof value !== 'object' || value === null) return false;
	const provider = value as Partial<StoredProvider>;
	return (
		typeof provider.id === 'string' &&
		typeof provider.name === 'string' &&
		typeof provider.apiKey === 'string' &&
		typeof provider.baseUrl === 'string'
	);
}
