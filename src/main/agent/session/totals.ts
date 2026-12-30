import type {
	AgentCostSource,
	AgentUsageEvent,
	AgentUsageTotal,
} from '../../../shared/agent_types';

const SOURCES: readonly AgentCostSource[] = ['provider', 'gateway', 'computed', 'override', 'estimated'];

/** Sums usage events per message (run), per chat (session) or per UTC day. */
export function totals(
	events: readonly AgentUsageEvent[],
	by: 'message' | 'chat' | 'day' | 'month' | 'model'
): AgentUsageTotal[] {
	const groups = new Map<string, AgentUsageEvent[]>();
	for (const event of events) {
		const key =
			by === 'chat'
				? event.sessionId
				: by === 'day'
					? event.ts.slice(0, 10)
					: by === 'month'
						? event.ts.slice(0, 7)
						: by === 'model'
							? `${event.providerId}/${event.modelId}`
							: (event.runId ?? '');
		const group = groups.get(key);
		if (group) group.push(event);
		else groups.set(key, [event]);
	}
	return [...groups].map(([key, calls]) => {
		const priced = calls.filter((call) => call.costMicros !== undefined);
		const unknownCalls = calls.filter((call) => call.costMicros === undefined && !call.local).length;
		const sum = (
			field: 'inputTokens' | 'outputTokens' | 'cachedTokens' | 'cacheWriteTokens' | 'reasoningTokens'
		): number => calls.reduce((total, call) => total + call[field], 0);
		return {
			key,
			calls: calls.length,
			unknownCalls,
			inputTokens: sum('inputTokens'),
			outputTokens: sum('outputTokens'),
			cachedTokens: sum('cachedTokens'),
			cacheWriteTokens: sum('cacheWriteTokens'),
			reasoningTokens: sum('reasoningTokens'),
			...(priced.length
				? {
						costMicros: priced.reduce((total, call) => total + (call.costMicros ?? 0), 0),
						currency: priced[0].currency,
					}
				: {}),
			precision: unknownCalls
				? 'unknown'
				: priced.length
					? SOURCES[
							priced.reduce(
								(highest, call) => Math.max(highest, SOURCES.indexOf(call.reportedBy ?? 'estimated')),
								-1
							)
						]
					: 'local',
		};
	});
}
