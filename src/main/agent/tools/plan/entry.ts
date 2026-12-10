import type { COST_CLASSES } from './schema';

export interface JournalEntry {
	readonly at: string;
	readonly type:
		| 'plan_created'
		| 'plan_revised'
		| 'step_proposed'
		| 'step_approved'
		| 'step_declined'
		| 'step_done'
		| 'step_failed'
		| 'stopped';
	readonly reason: string;
	readonly sessionId?: string;
	readonly goal?: string;
	readonly step?: number;
	readonly title?: string;
	readonly costClass?: (typeof COST_CLASSES)[number];
	readonly irreversible?: boolean;
}

export interface Spend {
	readonly costMicros: number;
	readonly unknownCalls: number;
}

export type Verdict = { readonly verdict: 'continue' } | { readonly verdict: 'stop'; readonly reason: string };
