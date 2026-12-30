import { voiceUsage } from '../../../../src/main/agent/realtime_voice/cost';

const pricing = { input: 4, cachedInput: 0.4, output: 16, audioInput: 32, cachedAudioInput: 0.4, audioOutput: 64, imageInput: 5, cachedImageInput: 0.5 };
const usage = {
	input_tokens: 1_600,
	output_tokens: 300,
	input_token_details: {
		text_tokens: 500,
		audio_tokens: 1_000,
		image_tokens: 100,
		cached_tokens: 700,
		cached_tokens_details: { text_tokens: 200, audio_tokens: 500, image_tokens: 0 },
	},
	output_token_details: { text_tokens: 100, audio_tokens: 200 },
};

it('prices text, audio and pictures apart, and what was cached at its own price', () => {
	const micros = 300 * 4 + 200 * 0.4 + 500 * 32 + 500 * 0.4 + 100 * 5 + 100 * 16 + 200 * 64;
	const { costMicros, ...rest } = voiceUsage(usage, pricing as never);
	expect(costMicros).toBeCloseTo(micros, 3);
	expect(rest).toEqual({ inputTokens: 1_600, outputTokens: 300, cachedTokens: 700, currency: 'USD', reportedBy: 'computed' });
});

it('counts the tokens and claims no cost for a model without a price', () => {
	expect(voiceUsage(usage)).toEqual({ inputTokens: 1_600, outputTokens: 300, cachedTokens: 700 });
});

it.each([undefined, null, 'none', { input_tokens: -5, input_token_details: { text_tokens: 10, cached_tokens_details: { text_tokens: 50 } } }])(
	'never makes a cost of less than nothing from %j',
	(broken) => {
		expect(voiceUsage(broken, { input: 4 } as never)).toEqual({ inputTokens: 0, outputTokens: 0, cachedTokens: 0, costMicros: 0, currency: 'USD', reportedBy: 'computed' });
	}
);
