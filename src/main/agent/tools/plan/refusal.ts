import type { JournalEntry } from './entry';
import { proposal } from './proposal';

export function refusal(
	entries: readonly JournalEntry[],
	step: number,
	status: 'approved' | 'declined' | 'done' | 'failed'
): string | undefined {
	const proposed = proposal(entries, step);
	if (!proposed) return `The current plan has no step ${step}.`;
	if (status !== 'done' || !proposed.irreversible) return undefined;
	const at = entries.indexOf(proposed);
	return entries.slice(at).some((entry) => entry.type === 'step_approved' && entry.step === step)
		? undefined
		: `Step ${step} cannot be undone, so it can be marked done only after the user's approval is recorded. Record it as approved first.`;
}
