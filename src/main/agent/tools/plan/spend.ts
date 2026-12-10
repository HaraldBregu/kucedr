import { readUsageEvents } from '../../session/events';
import type { JournalEntry, Spend } from './entry';

export async function planSpend(sessions: string, entries: readonly JournalEntry[]): Promise<Spend> {
	const since = entries.find((entry) => entry.type === 'plan_created')?.at ?? '';
	const ids = [...new Set(entries.flatMap((entry) => (entry.sessionId ? [entry.sessionId] : [])))];
	const calls = (await readUsageEvents(sessions, ids)).filter((call) => call.ts >= since);
	return {
		costMicros: calls.reduce((total, call) => total + (call.costMicros ?? 0), 0),
		unknownCalls: calls.filter((call) => call.costMicros === undefined && !call.local).length,
	};
}
