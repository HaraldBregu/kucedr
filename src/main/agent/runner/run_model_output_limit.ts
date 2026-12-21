import { findModel } from '../../models';
import { modelContextWindow } from '../../../shared/model_context';

export const DEFAULT_MODEL_OUTPUT_TOKENS = 8_192;
export const LIVE_MODEL_OUTPUT_TOKENS = 32_768;

export function modelOutputLimit(
	providerId: string,
	modelId: string,
	options: Record<string, unknown>,
	liveMaximum?: number
): number {
	const metadata = findModel(providerId, 'llm', modelId)?.metadata;
	const inputs = metadata?.inputs;
	const preferred = metadata?.outputTokensField;
	const configured = [
		...(preferred ? [options[preferred]] : []),
		options.max_output_tokens,
		options.max_completion_tokens,
		options.max_tokens,
		options.maxTokens,
	].find((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0);
	const contract = (preferred ? inputs?.[preferred] : undefined) ??
		inputs?.max_output_tokens ?? inputs?.max_completion_tokens ?? inputs?.max_tokens;
	const live = metadata ? undefined : liveMaximum;
	const maximum = contract?.maximum ?? live;
	const catalogDefault = metadata?.defaultOutputTokens ?? contract?.default;
	const contextWindow = modelContextWindow(metadata);
	const fallback =
		typeof maximum !== 'number'
			? DEFAULT_MODEL_OUTPUT_TOKENS
			: live
				? Math.min(maximum, LIVE_MODEL_OUTPUT_TOKENS)
				: Math.min(maximum, contextWindow ? Math.floor(contextWindow / 4) : maximum);
	const selected = configured ?? (typeof catalogDefault === 'number' ? catalogDefault : fallback);
	return Math.max(1, Math.floor(Math.min(selected, typeof maximum === 'number' ? maximum : 65_536)));
}
