import { safeStorage } from 'electron';
import { isSafeStorageAvailable } from '../shared/safe_storage';

export function hookSeal(token: string): string {
	if (!isSafeStorageAvailable()) throw new Error('Secure storage is unavailable.');
	return safeStorage.encryptString(token).toString('base64');
}
