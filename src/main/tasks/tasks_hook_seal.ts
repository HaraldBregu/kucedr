import { safeStorage } from 'electron';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import { phrase } from '../phrase';

export function hookSeal(token: string): string {
	if (!isSafeStorageAvailable()) throw new Error(phrase('secureStorage'));
	return safeStorage.encryptString(token).toString('base64');
}
