import { safeStorage } from 'electron';

export function hookOpen(sealed: string): string {
	try {
		return safeStorage.decryptString(Buffer.from(sealed, 'base64'));
	} catch {
		return '';
	}
}
