import { randomBytes } from 'node:crypto';

export function hookToken(): string {
	return randomBytes(32).toString('base64url');
}
