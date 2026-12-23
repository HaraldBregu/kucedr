import { phrase } from '../phrase';

export class VaultError extends Error {
	constructor(readonly damaged = false) {
		super(phrase('vaultClosed'));
	}
}
