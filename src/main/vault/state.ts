import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import type { VaultState } from '../../shared/vault';
import { writeFileAtomic } from '../browser/write';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import { userDataLocation } from '../shared/user_data_location';
import { convertVault } from './convert';
import { vaultKey } from './key';

const file = path.join(userDataLocation(), 'settings', 'vault.json');

let enabled = false;
let key: string | undefined;
let broken = false;
let notice = false;
let pending = false;
try {
	const saved = JSON.parse(readFileSync(file, 'utf8')) as {
		enabled?: unknown;
		key?: unknown;
		notice?: unknown;
		pending?: unknown;
	};
	enabled = saved.enabled !== false;
	key = typeof saved.key === 'string' ? saved.key : undefined;
	notice = saved.notice === true;
	pending = saved.pending === true;
} catch (error) {
	broken = (error as NodeJS.ErrnoException).code !== 'ENOENT';
	enabled = broken;
}

export const isVaultEnabled = (): boolean => enabled;
export const sealedVaultKey = (): string | undefined => key;

export function getVault(): VaultState {
	return { enabled, available: isSafeStorageAvailable(), notice };
}

/** Run when the vault is turned on or off, after the on-disk conversion. Kept out of `vault/` to
 * avoid an import cycle with the data stores that register here. */
const vaultHooks: Array<() => void> = [];
export function registerVaultHook(hook: () => void): void {
	vaultHooks.push(hook);
}

export function setVault(next: boolean, upgraded = false): VaultState {
	if (typeof next !== 'boolean') throw new Error('Invalid encryption setting.');
	if (broken) throw new Error('Encryption settings could not be read, so nothing was changed.');
	if (next && !key) {
		if (!isSafeStorageAvailable()) throw new Error('Secure storage is unavailable.');
		key = safeStorage.encryptString(randomBytes(32).toString('base64')).toString('base64');
	}
	if (next) vaultKey();
	const changed = next !== enabled;
	save(next, upgraded, changed || pending);
	enabled = next;
	notice = upgraded;
	pending = changed || pending;
	if (changed) convert();
	return getVault();
}

export function resumeVault(): void {
	if (pending) convert();
}

function save(on: boolean, told: boolean, converting: boolean): void {
	writeFileAtomic(
		file,
		JSON.stringify({ enabled: on, key, ...(told ? { notice: true } : {}), ...(converting ? { pending: true } : {}) })
	);
}

function convert(): void {
	convertVault();
	// The tasks store is sealed through electron-store, not as a plain file, so it is
	// rewritten under the vault's new state by whichever store registered a hook.
	for (const hook of vaultHooks) hook();
	save(enabled, notice, false);
	pending = false;
}
