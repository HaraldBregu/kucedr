export class VaultError extends Error {
	constructor(readonly damaged = false) {
		super('Encrypted data could not be opened with the system keystore.');
	}
}
