import { generateKeyPairSync } from 'node:crypto';
import type { Keystore } from './types';

export function keypair(keystore: Keystore): { publicKey: string; sealed: string } {
	const { publicKey, privateKey } = generateKeyPairSync('ed25519');
	return {
		publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
		sealed: keystore.seal(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()),
	};
}
