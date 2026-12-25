import { createCipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { safeStorage } from 'electron';

const root = `/tmp/kucedr-providers-store-test-${process.pid}`;

jest.mock('../../../../src/main/shared/user_data_location', () => ({
	userDataLocation: () => root,
}));

beforeEach(() => {
	rmSync(root, { recursive: true, force: true });
	mkdirSync(`${root}/settings`, { recursive: true });
	mkdirSync(`${root}/providers`, { recursive: true });
	writeFileSync(`${root}/providers/settings.json`, '{}');
	jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(true);
	jest.mocked(safeStorage.decryptString).mockImplementation((value) => value.toString());
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

it('moves encrypted storage providers into settings.json', () => {
	const encryptedProviders = Buffer.from(
		JSON.stringify([
			{
				id: 'a00c674a-c8c8-4d01-930f-ad690b3d0123',
				name: 'Archive',
				endpoint: 'https://storage.example.test',
				region: 'auto',
				bucket: 'archive',
				accessKeyId: 'access-key',
				secretAccessKey: 'secret-key',
				forcePathStyle: false,
			},
		])
	).toString('base64');
	writeFileSync(`${root}/settings/storage.json`, JSON.stringify({ encryptedProviders }));

	let providersStore!: typeof import('../../../../src/main/providers/providers_store').providersStore;
	jest.isolateModules(() => {
		({ providersStore } = require('../../../../src/main/providers/providers_store'));
	});

	expect(providersStore.get('storage')).toEqual([
		expect.objectContaining({
			name: 'Archive',
			encryptedSecretAccessKey: Buffer.from('secret-key').toString('base64'),
		}),
	]);
	expect(providersStore.path).toBe(`${root}/providers/settings.json`);
	expect(existsSync(`${root}/settings/storage.json`)).toBe(false);
});

it('shares settings.json with storage connections', () => {
	let storageProviders!: typeof import('../../../../src/main/storage/providers').storageProviders;
	let getModelProvidersState!: typeof import('../../../../src/main/providers/providers_store').getModelProvidersState;
	let setModelProvidersState!: typeof import('../../../../src/main/providers/providers_store').setModelProvidersState;
	jest.isolateModules(() => {
		({ storageProviders } = require('../../../../src/main/storage/providers'));
		({
			getModelProvidersState,
			setModelProvidersState,
		} = require('../../../../src/main/providers/providers_store'));
	});

	const storage = storageProviders.save({
		name: 'Archive',
		endpoint: 'https://storage.example.test',
		region: 'auto',
		bucket: 'archive',
		accessKeyId: 'access-key',
		secretAccessKey: 'secret-key',
		forcePathStyle: false,
	});
	setModelProvidersState([
		{ id: 'openai', name: 'OpenAI', apiKey: 'saved-key', baseUrl: 'https://api.openai.com/v1' },
	]);

	expect(storageProviders.list()).toEqual([storage]);
	expect(getModelProvidersState()).toHaveLength(1);
});

it('persists enabled plugin providers separately from credentials', () => {
	let getEnabledPluginProviders!: typeof import('../../../../src/main/providers/providers_store').getEnabledPluginProviders;
	let setPluginProviderEnabled!: typeof import('../../../../src/main/providers/providers_store').setPluginProviderEnabled;
	jest.isolateModules(() => {
		({
			getEnabledPluginProviders,
			setPluginProviderEnabled,
		} = require('../../../../src/main/providers/providers_store'));
	});
	expect(getEnabledPluginProviders()).toEqual({ database: [], storage: [] });
	setPluginProviderEnabled('database', 'pinecone/pinecone', true);
	setPluginProviderEnabled('storage', 'supabase/supabase-storage', true);
	setPluginProviderEnabled('database', 'pinecone/pinecone', false);
	expect(getEnabledPluginProviders()).toEqual({
		database: [],
		storage: ['supabase/supabase-storage'],
	});
});

it('migrates decryptable provider keys into the direct settings store', () => {
	const key = randomBytes(32);
	const vaultId = 'legacy-vault';
	const nonce = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, nonce);
	cipher.setAAD(Buffer.from(JSON.stringify([vaultId, 'models', 'openai', 1]), 'utf8'));
	const ciphertext = Buffer.concat([
		cipher.update(
			JSON.stringify({ name: 'OpenAI', apiKey: 'saved-key', baseUrl: 'https://api.openai.com/v1' })
		),
		cipher.final(),
	]);
	writeFileSync(
		`${root}/settings/provider-vault.json`,
		JSON.stringify({
			protectedKey: Buffer.from(key.toString('base64')).toString('base64'),
			records: {
				'models:openai': {
					vaultId,
					kind: 'models',
					providerId: 'openai',
					schemaVersion: 1,
					ciphertext: ciphertext.toString('base64'),
					nonce: nonce.toString('base64'),
					tag: cipher.getAuthTag().toString('base64'),
				},
			},
		})
	);

	let getModelProvidersState!: typeof import('../../../../src/main/providers/providers_store').getModelProvidersState;
	jest.isolateModules(() => {
		({ getModelProvidersState } = require('../../../../src/main/providers/providers_store'));
	});

	expect(getModelProvidersState()).toEqual([
		{ id: 'openai', name: 'OpenAI', apiKey: 'saved-key', baseUrl: 'https://api.openai.com/v1' },
	]);
	expect(existsSync(`${root}/settings/provider-vault.json`)).toBe(false);
});
