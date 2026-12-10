import type { JournalEntry, Spend, Verdict } from './entry';

const COST_LIMIT_MICROS = 5_000_000;
const UNKNOWN_CALL_LIMIT = 50;
const REPLAN_LIMIT = 3;

export function verdict(entries: readonly JournalEntry[], spend: Spend): Verdict {
	const stop = (reason: string): Verdict => ({ verdict: 'stop', reason });
	if (entries.some((entry) => entry.type === 'stopped')) return stop('The user stopped this plan.');
	const current = entries.slice(
		entries.findLastIndex((entry) => entry.type === 'plan_created' || entry.type === 'plan_revised')
	);
	const failures = new Map<number, number>();
	for (const entry of current)
		if (entry.type === 'step_failed' && entry.step !== undefined)
			failures.set(entry.step, (failures.get(entry.step) ?? 0) + 1);
	const failed = [...failures].find(([, count]) => count >= 2);
	if (failed) return stop(`Step ${failed[0]} failed twice. Do not try it again; tell the user what failed.`);
	const replans = entries
		.slice(entries.findLastIndex((entry) => entry.type === 'step_done') + 1)
		.filter((entry) => entry.type === 'plan_revised').length;
	if (replans > REPLAN_LIMIT)
		return stop(`The goal was planned again ${replans} times without a step done. Ask the user how to go on.`);
	if (spend.costMicros > COST_LIMIT_MICROS)
		return stop(`The plan has spent more than its limit of $${COST_LIMIT_MICROS / 1_000_000}.`);
	if (spend.unknownCalls > UNKNOWN_CALL_LIMIT)
		return stop(`The plan has made more than ${UNKNOWN_CALL_LIMIT} model calls of unknown cost, its limit.`);
	return { verdict: 'continue' };
}
