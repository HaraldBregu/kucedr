export function privateKeys(): string[] {
	return process.platform === 'darwin'
		? ['id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519'].map((name) => `/**/${name}`)
		: [];
}
