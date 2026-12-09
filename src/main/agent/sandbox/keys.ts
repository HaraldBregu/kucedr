export function privateKeys(): string[] {
	return process.platform === 'darwin'
		? ['id_rsa', 'id_dsa', 'id_ecdsa', 'id_ecdsa_sk', 'id_ed25519', 'id_ed25519_sk'].map(
				(name) => `/**/${name}`
			)
		: [];
}
