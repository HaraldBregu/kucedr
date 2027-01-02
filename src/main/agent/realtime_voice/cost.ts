import type { ModelPricing } from '../../../shared/model_types';

const count = (value: unknown): number => Math.max(0, Number(value) || 0);
const fields = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

export function voiceUsage(usage: unknown, pricing?: ModelPricing): Record<string, unknown> {
	const all = fields(usage);
	const input = fields(all.input_token_details);
	const cached = fields(input.cached_tokens_details);
	const output = fields(all.output_token_details);
	const fresh = (key: string): number => Math.max(0, count(input[key]) - count(cached[key]));
	const usd = pricing
		? (fresh('text_tokens') * (pricing.input ?? 0) +
				count(cached.text_tokens) * (pricing.cachedInput ?? 0) +
				fresh('audio_tokens') * (pricing.audioInput ?? 0) +
				count(cached.audio_tokens) * (pricing.cachedAudioInput ?? 0) +
				fresh('image_tokens') * (pricing.imageInput ?? 0) +
				count(cached.image_tokens) * (pricing.cachedImageInput ?? 0) +
				count(output.text_tokens) * (pricing.output ?? 0) +
				count(output.audio_tokens) * (pricing.audioOutput ?? 0)) /
			1e6
		: undefined;
	return {
		inputTokens: count(all.input_tokens),
		outputTokens: count(all.output_tokens),
		cachedTokens: count(input.cached_tokens),
		...(usd === undefined ? {} : { costMicros: usd * 1e6, currency: 'USD', reportedBy: 'computed' }),
	};
}
