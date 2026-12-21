import type { ModelPricing } from '../../../../shared/model_types';
import { effective } from './effective';
import type { LlmUsage } from './llm_types';

/** Adds a list-price cost in micro-units when the provider reported none. */
export function price(
	usage: LlmUsage,
	pricing: ModelPricing | undefined,
	local = false,
	at = new Date(),
	source: 'computed' | 'override' = 'computed'
): LlmUsage {
	if (usage.costMicros !== undefined) return usage;
	if (local) return { ...usage, local };
	const row = effective(pricing, at.toISOString().slice(0, 10));
	if (!row || usage.inputTokens <= 0) return usage;
	const rates = row.above && usage.inputTokens > row.above.inputTokens ? row.above : row;
	if (rates.input === undefined || rates.output === undefined) return usage;
	const cached = usage.cachedTokens ?? 0;
	const written = usage.cacheWriteTokens ?? 0;
	const snapshot = {
		input: rates.input,
		output: rates.output,
		cachedInput: rates.cachedInput ?? rates.input,
		cacheWrite: rates.cacheWrite ?? rates.input,
		...(row.from === undefined ? {} : { from: row.from }),
		date: row.date,
		...(row.url === undefined ? {} : { url: row.url }),
	};
	const pico = (count: number, rate: number): number => count * Math.round(rate * 1_000_000);
	return {
		...usage,
		costMicros: Math.round(
			(pico(Math.max(0, usage.inputTokens - cached - written), snapshot.input) +
				pico(cached, snapshot.cachedInput) +
				pico(written, snapshot.cacheWrite) +
				pico(usage.outputTokens, snapshot.output)) /
				1_000_000
		),
		currency: 'USD',
		reportedBy: source,
		price: snapshot,
	};
}
