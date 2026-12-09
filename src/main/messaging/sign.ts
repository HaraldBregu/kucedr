import { createPrivateKey, sign as edSign } from 'node:crypto';

export function sign(privateKey: string, payload: string): string {
	return edSign(null, Buffer.from(payload), createPrivateKey(privateKey)).toString('base64');
}
