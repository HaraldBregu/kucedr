import { createPublicKey, verify as edVerify } from 'node:crypto';

export function verify(publicKey: string, payload: string, signature: string): boolean {
	try {
		return edVerify(
			null,
			Buffer.from(payload),
			createPublicKey(publicKey),
			Buffer.from(signature, 'base64')
		);
	} catch {
		return false;
	}
}
