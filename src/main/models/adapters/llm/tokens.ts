import type { ModelCache } from '../../../../shared/model_types';
import type { LlmUsage } from './llm_types';

export function tokens(usage: LlmUsage, source: unknown, cache: ModelCache | undefined, costUsdPath?: string, gateway?: boolean): LlmUsage {
	const read = (paths: readonly string[] | undefined) =>
		paths
			?.map((path) =>
				path
					.split('.')
					.reduce<unknown>(
						(value, key) => (value as Record<string, unknown> | null | undefined)?.[key],
						source
					)
			)
			.find((value): value is number => typeof value === 'number');
	const costUsd = costUsdPath ? read([costUsdPath]) : undefined;
	const cachedTokens = read(cache?.readTokens);
	const cacheWriteTokens = read(cache?.writeTokens);
	const reasoningTokens = read([
		'usage.completion_tokens_details.reasoning_tokens',
		'usage.output_tokens_details.reasoning_tokens',
	]);
	const separate =
		reasoningTokens !== undefined &&
		reasoningTokens > 0 &&
		read(['usage.total_tokens']) === usage.inputTokens + usage.outputTokens + reasoningTokens;
	return {
		...usage,
		...(costUsd !== undefined && Number.isFinite(costUsd) && costUsd >= 0
			? { costMicros: Math.round(costUsd * 1_000_000), currency: 'USD', reportedBy: gateway ? ('gateway' as const) : ('provider' as const) }
			: {}),
		...(cachedTokens === undefined ? {} : { cachedTokens }),
		...(cacheWriteTokens === undefined ? {} : { cacheWriteTokens }),
		...(reasoningTokens === undefined ? {} : { reasoningTokens }),
		...(separate ? { outputTokens: usage.outputTokens + reasoningTokens } : {}),
	};
}
