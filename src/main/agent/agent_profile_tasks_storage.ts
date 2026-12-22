import { isVaultEnabled } from '../vault/state';
import { seal } from '../vault/seal';
import { unseal } from '../vault/unseal';
import { VaultError } from '../vault/error';

export const TASKS_STORE_MARKER = 'kucedr-tasks-v1:';

// Set while the sealed store cannot be opened, so it is never written over.
let unreadable = false;

/** Serializes the tasks store file: plain JSON while the vault is off, marker+base64 sealed when on. */
export function serializeTaskStore<T>(value: T): string {
	if (unreadable) throw new Error('The tasks store could not be read, so it is not written over.');
	const json = JSON.stringify(value, null, '\t');
	if (!isVaultEnabled()) return json;
	return TASKS_STORE_MARKER + seal(json).toString('base64');
}

/** Reads a tasks store file back: a sealed marker file, or plain JSON (current or legacy). */
export function deserializeTaskStore<T>(data: string): T {
	const text = data.trim();
	if (!text.startsWith(TASKS_STORE_MARKER)) return JSON.parse(text);
	try {
		const value = JSON.parse(unseal(Buffer.from(text.slice(TASKS_STORE_MARKER.length), 'base64')).toString('utf8'));
		unreadable = false;
		return value;
	} catch (error) {
		if (error instanceof VaultError) {
			unreadable = true;
			// A store sealed under a key this machine cannot open must not stop the app from
			// starting; the file is left untouched for when the key is available again.
			console.warn('[tasks] The tasks store could not be decrypted and is being ignored.');
			return {} as T;
		}
		throw error;
	}
}