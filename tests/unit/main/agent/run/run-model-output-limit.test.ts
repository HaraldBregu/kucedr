const findModel = jest.fn();

jest.mock('../../../../../src/main/models', () => ({ findModel }));

import { modelOutputLimit } from '../../../../../src/main/agent/runner/run_model_output_limit';

beforeEach(() => {
	findModel.mockReset();
});

it('uses the provider-documented default instead of the maximum output capability', () => {
	findModel.mockReturnValue({
		metadata: {
			defaultOutputTokens: 32_768,
			inputs: { max_tokens: { type: 'integer', maximum: 384_000 } },
		},
	});

	expect(modelOutputLimit('deepseek', 'deepseek-flash', {})).toBe(32_768);
});

it('uses a catalog maximum as the default request size', () => {
	findModel.mockReturnValue({
		metadata: { inputs: { max_tokens: { type: 'integer', maximum: 384_000 } } },
	});

	expect(modelOutputLimit('provider', 'model', {})).toBe(384_000);
});

it('uses the configured completion token budget and bounds it by the documented maximum', () => {
	findModel.mockReturnValue({
		metadata: {
			outputTokensField: 'max_completion_tokens',
			inputs: {
				max_tokens: { type: 'integer', maximum: 131_072 },
				max_completion_tokens: { type: 'integer', maximum: 131_072 },
			},
		},
	});

	expect(modelOutputLimit('inception', 'mercury-3', {
		max_completion_tokens: 100_000,
		max_tokens: 1_000,
	})).toBe(100_000);
	expect(modelOutputLimit('inception', 'mercury-3', { max_completion_tokens: 150_000 })).toBe(131_072);
	expect(modelOutputLimit('inception', 'mercury-3', { max_tokens: 24_000 })).toBe(24_000);
});

it('sends the configured value as it is for models without a documented maximum', () => {
	expect(modelOutputLimit('provider', 'model', { max_completion_tokens: 100_000 })).toBe(100_000);
});

it('gives no limit when neither the model nor the user declares one', () => {
	expect(modelOutputLimit('provider', 'model', {})).toBeUndefined();
	findModel.mockReturnValue({ metadata: { contextWindow: 200_000, inputs: {} } });
	expect(modelOutputLimit('provider', 'model', {})).toBeUndefined();
});

it('never makes a limit of the maximum a live list reports, but keeps a configured value below it', () => {
	expect(modelOutputLimit('provider', 'live-model', {}, 32_768)).toBeUndefined();
	expect(modelOutputLimit('provider', 'live-model', { max_tokens: 100_000 }, 32_768)).toBe(32_768);
	expect(modelOutputLimit('provider', 'live-model', { max_tokens: 1_000 }, 32_768)).toBe(1_000);
});

it.each([0, -1, Number.NaN, '4096', null])('ignores the configured value %p', (value) => {
	expect(modelOutputLimit('provider', 'model', { max_tokens: value })).toBeUndefined();
});

it('leaves room for the input when the documented maximum is close to the context window', () => {
	findModel.mockReturnValue({
		metadata: { contextWindow: 16_000, inputs: { max_tokens: { type: 'integer', maximum: 16_000 } } },
	});
	expect(modelOutputLimit('provider', 'model', {})).toBe(4_000);
});

it('bounds a configured value only by the documented maximum', () => {
	findModel.mockReturnValue({ metadata: { inputs: { max_tokens: { type: 'integer', maximum: 384_000 } } } });
	expect(modelOutputLimit('provider', 'model', { max_tokens: 100_000 })).toBe(100_000);
});
