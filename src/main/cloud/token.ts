let current: () => string | null = () => null;
let restored: Promise<void> = Promise.resolve();

/** The signed-in account's access token, used as the key of `account` providers. */
export function accountToken(): string | null {
	return current();
}

/** Settles once the account saved on this computer is signed in again after a start, or cannot be. */
export function accountRestored(): Promise<void> {
	return restored;
}

export function setAccountToken(getter: () => string | null, ready: Promise<void>): void {
	current = getter;
	restored = ready;
}
