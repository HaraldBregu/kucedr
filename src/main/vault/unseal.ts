import { createDecipheriv } from 'node:crypto';
import { VaultError } from './error';
import { vaultKey } from './key';
import { MAGIC } from './magic';

export function unseal(raw: Buffer): Buffer {
	if (!raw.subarray(0, MAGIC.length).equals(MAGIC)) return raw;
	const iv = MAGIC.length;
	const tag = iv + 12;
	const data = tag + 16;
	const key = vaultKey();
	try {
		const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(iv, tag));
		decipher.setAuthTag(raw.subarray(tag, data));
		return Buffer.concat([decipher.update(raw.subarray(data)), decipher.final()]);
	} catch {
		throw new VaultError(true);
	}
}
