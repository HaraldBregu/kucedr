export const LOCK_IDLE_MINUTES: readonly number[] = [0, 1, 5, 15, 30, 60];

export interface LockState {
	readonly enabled: boolean;
	readonly locked: boolean;
	readonly touchId: boolean;
	readonly touchIdAvailable: boolean;
	/** Unlock with Windows Hello (PIN, fingerprint or face). */
	readonly hello: boolean;
	/** Windows Hello is available and configured for this user. */
	readonly helloAvailable: boolean;
	readonly idleMinutes: number;
	readonly resetAvailable: boolean;
}

// How the person at the computer proves it is them before a saved password is shown or copied.
export type UserCheck = 'touchId' | 'hello' | 'passphrase' | 'primary' | 'none';

export interface LockUpdate {
	readonly enabled: boolean;
	readonly passphrase?: string;
	readonly current?: string;
	readonly touchId?: boolean;
	readonly hello?: boolean;
	readonly idleMinutes?: number;
}
