import type { ModelPricing } from '../../../../shared/model_types';
import type { LlmUsage } from './llm_types';

/** Adds a list-price cost estimate when the provider reported none. */
export function price(usage: LlmUsage, pricing: ModelPricing | undefined): LlmUsage {
	if (!pricing || usage.costUsd !== undefined) return usage;
	const rates = pricing.above && usage.inputTokens > pricing.above.inputTokens ? pricing.above : pricing;
	const cached = usage.cachedTokens ?? 0;
	const written = usage.cacheWriteTokens ?? 0;
	const costUsd =
		(Math.max(0, usage.inputTokens - cached - written) * rates.input +
			cached * (rates.cachedInput ?? rates.input) +
			written * (rates.cacheWrite ?? rates.input) +
			usage.outputTokens * rates.output) /
		1_000_000;
	return { ...usage, costUsd, costPriceDate: pricing.date };
}
