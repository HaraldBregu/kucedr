// What Settings shows of a saved key: its last four characters, or none of a short one.
export function hint(secret: string): string {
	return secret.length < 12 ? '••••' : `••••${secret.slice(-4)}`;
}
