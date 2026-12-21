import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { safeStorage } from 'electron';

let root: string;
let previousDataRoot: string | undefined;

interface StorageModule {
	serializeTaskStore<T>(value: T): string;
	deserializeTaskStore<T>(data: string): T;
}

function loadStorageModule(): StorageModule {
	let loaded: StorageModule | undefined;
	jest.isolateModules(() => {
		loaded = require('../../../../src/main/agent/agent_profile_tasks_storage');
	});
	if (!loaded) throw new Error('Failed to load the tasks storage module.');
	return loaded;
}

function withVaultState(enabled: boolean): void {
	const settings = path.join(root, 'settings');
	mkdirSync(settings, { recursive: true });
	// The same arrangement setVault writes: the raw key sealed through the keystore.
	const key = enabled
		? safeStorage.encryptString(randomBytes(32).toString('base64')).toString('base64')
		: undefined;
	writeFileSync(
		path.join(settings, 'vault.json'),
		JSON.stringify({ enabled, ...(key ? { key } : {}) }),
		'utf8'
	);
}

beforeEach(() => {
	root = mkdtempSync(path.join(os.tmpdir(), 'kucedr-tasks-storage-'));
	previousDataRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
	if (previousDataRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previousDataRoot;
});

test('writes and reads plain JSON while the vault is off', () => {
	withVaultState(false);
	const { serializeTaskStore, deserializeTaskStore } = loadStorageModule();
	const state = { schedules: [{ id: 's1', name: 'Nightly', prompt: 'Summarise the day' }] };
	const file = serializeTaskStore(state);
	expect(file.startsWith('kucedr-tasks-v1:')).toBe(false);
	expect(deserializeTaskStore(file)).toEqual(state);
});

test('seals the store while the vault is on and reads it back', () => {
	withVaultState(true);
	const { serializeTaskStore, deserializeTaskStore } = loadStorageModule();
	const state = { schedules: [{ id: 's1', name: 'Nightly', prompt: 'Summarise the day' }] };
	const file = serializeTaskStore(state);
	expect(file).toMatch(/^kucedr-tasks-v1:[A-Za-z0-9+/=]+$/);
	expect(file).not.toContain('Summarise the day');
	expect(deserializeTaskStore(file)).toEqual(state);
});

test('reads a legacy plain store that predates the marker', () => {
	withVaultState(true);
	const { deserializeTaskStore } = loadStorageModule();
	const legacy = JSON.stringify({ schedules: [{ id: 's1', prompt: 'x' }] });
	expect(deserializeTaskStore(legacy)).toEqual({ schedules: [{ id: 's1', prompt: 'x' }] });
});

test('stops the app from failing on a store sealed under an unreadable key', () => {
	withVaultState(true);
	const first = loadStorageModule();
	const sealed = first.serializeTaskStore({ schedules: [{ id: 's1', prompt: 'x' }] });
	// The key changes, so the sealed payload can no longer be decrypted.
	withVaultState(true);
	const second = loadStorageModule();
	expect(second.deserializeTaskStore(sealed)).toEqual({});
});