import type { JournalEntry } from './entry';

export function proposal(entries: readonly JournalEntry[], step: number): JournalEntry | undefined {
	return entries
		.slice(entries.findLastIndex((entry) => entry.type === 'plan_created' || entry.type === 'plan_revised'))
		.find((entry) => entry.type === 'step_proposed' && entry.step === step);
}
