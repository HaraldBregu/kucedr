const LEASE_MS = 2 * 60_000;

export interface Lease {
	readonly chat: string;
	readonly runId: string;
	readonly until: number;
}

// Only one chat controls the computer at a time; its hold lapses two minutes after its last call.
let lease: Lease | undefined;

export const computerHolder = (): Lease | undefined => (lease && Date.now() < lease.until ? lease : undefined);

export function holdComputer(chat: string, runId: string): void {
	lease = { chat, runId, until: Date.now() + LEASE_MS };
}

export function releaseComputer(): void {
	lease = undefined;
}
