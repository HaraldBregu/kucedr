import type {
	AgentCostSource,
	AgentPriceSnapshot,
	AgentUsageEvent,
} from '../../../shared/agent_types';
import { metric } from './metric';

/** Reads one traced `model_call_end` as a usage event. */
export function usageEvent(
	event: { usage?: unknown; providerId?: unknown; model?: unknown },
	context: { sessionId: string; runId?: string; providerId?: string; modelId?: string; ts: string }
): AgentUsageEvent {
	const usage =
		event.usage && typeof event.usage === 'object' ? (event.usage as Record<string, unknown>) : {};
	const legacy = metric(usage.costUsd);
	const costMicros =
		metric(usage.costMicros) ?? (legacy === undefined ? undefined : Math.round(legacy * 1_000_000));
	return {
		sessionId: context.sessionId,
		...(context.runId === undefined ? {} : { runId: context.runId }),
		providerId:
			typeof event.providerId === 'string' ? event.providerId : (context.providerId ?? 'unknown'),
		modelId: typeof event.model === 'string' ? event.model : (context.modelId ?? 'unknown'),
		ts: context.ts,
		inputTokens: metric(usage.inputTokens) ?? 0,
		outputTokens: metric(usage.outputTokens) ?? 0,
		cachedTokens: metric(usage.cachedTokens) ?? 0,
		cacheWriteTokens: metric(usage.cacheWriteTokens) ?? 0,
		reasoningTokens: metric(usage.reasoningTokens) ?? 0,
		...(costMicros === undefined
			? usage.local === true
				? { local: true }
				: {}
			: {
					costMicros,
					currency: typeof usage.currency === 'string' ? usage.currency : 'USD',
					reportedBy:
						typeof usage.reportedBy === 'string'
							? (usage.reportedBy as AgentCostSource)
							: typeof usage.costPriceDate === 'string'
								? 'computed'
								: 'provider',
					...(usage.price && typeof usage.price === 'object'
						? { price: usage.price as AgentPriceSnapshot }
						: {}),
				}),
	};
}
