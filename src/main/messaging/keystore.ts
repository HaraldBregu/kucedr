import { safeStorage } from 'electron';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import type { Keystore } from './types';

function secure(): typeof safeStorage {
	if (!isSafeStorageAvailable())
		throw new Error('Secure storage is unavailable, so agent messaging cannot sign messages.');
	return safeStorage;
}

export const osKeystore: Keystore = {
	seal: (text) => secure().encryptString(text).toString('base64'),
	open: (text) => secure().decryptString(Buffer.from(text, 'base64')),
};
