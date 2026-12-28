import { findModel } from '../../models';
import { modelContextWindow } from '../../../shared/model_context';

export const DEFAULT_MODEL_OUTPUT_TOKENS = 8_192;

export function modelOutputLimit(
	providerId: string,
	modelId: string,
	options: Record<string, unknown>,
	liveMaximum?: number
): number | undefined {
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
	const declared = contract?.maximum;
	const maximum = declared ?? (metadata ? undefined : liveMaximum);
	const catalogDefault = metadata?.defaultOutputTokens ?? contract?.default;
	const contextWindow = modelContextWindow(metadata);
	const selected =
		configured ??
		(typeof catalogDefault === 'number'
			? catalogDefault
			: typeof declared === 'number'
				? Math.min(declared, contextWindow ? Math.floor(contextWindow / 4) : declared)
				: undefined);
	if (selected === undefined) return undefined;
	return Math.max(1, Math.floor(Math.min(selected, typeof maximum === 'number' ? maximum : selected)));
}
