import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../../../shared/user_data_location';

let secret: Buffer | undefined;

function machineSecret(): Buffer {
	if (secret) return secret;
	const file = path.join(userDataLocation(), 'settings', 'cache_key');
	try {
		secret = readFileSync(file);
	} catch {
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		writeFileSync(file, randomBytes(32), { mode: 0o600, flag: 'wx' });
		secret = readFileSync(file);
	}
	return secret;
}

/** The prompt cache key a provider sees for a chat: never the chat's id, and different per provider. */
export function cacheKey(providerId: string, sessionId: string): string {
	return createHmac('sha256', machineSecret())
		.update(`${providerId.toLowerCase()}\0${sessionId}`)
		.digest('hex')
		.slice(0, 32);
}
