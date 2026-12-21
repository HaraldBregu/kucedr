import type { AgentTokenUsage } from '../../../../shared/agent_types';
import type { ModelPricing } from '../../../../shared/model_types';
import { price } from './price';

/** Prices a call whose token usage the provider did not report, from the run budget's estimate, and marks it estimated. */
export function estimate(
	usage: AgentTokenUsage | undefined,
	tokens: { inputTokens: number; outputTokens: number },
	pricing: ModelPricing | undefined,
	local = false
): AgentTokenUsage | undefined {
	if (local || usage?.local || usage?.reportedBy === 'provider' || usage?.reportedBy === 'gateway')
		return usage;
	const { costMicros: _cost, currency: _currency, reportedBy: _by, price: _price, ...rest } = usage ?? {};
	const priced = price({ ...rest, ...tokens }, pricing);
	return priced.costMicros === undefined ? usage : { ...priced, reportedBy: 'estimated' };
}
