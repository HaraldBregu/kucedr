import { createHash } from 'node:crypto';

export function hookDigest(token: string): Buffer {
	return createHash('sha256').update(token).digest();
}
