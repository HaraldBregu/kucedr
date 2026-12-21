let current: () => string | null = () => null;

/** The signed-in account's access token, used as the key of `account` providers. */
export function accountToken(): string | null {
	return current();
}

export function setAccountToken(getter: () => string | null): void {
	current = getter;
}
