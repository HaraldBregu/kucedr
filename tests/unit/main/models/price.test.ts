import { estimate } from '../../../../src/main/models/adapters/llm/estimate';
import { price } from '../../../../src/main/models/adapters/llm/price';
import { tokens } from '../../../../src/main/models/adapters/llm/tokens';
import { unitCost } from '../../../../src/main/models/pricing/unit';

const usage = { inputTokens: 1_000, outputTokens: 100 };
const pricing = { input: 2, output: 10, cachedInput: 0.2, cacheWrite: 2.5, date: '2026-12-01', url: 'https://maker.test/prices' } as never;
const day = new Date('2026-12-29T10:00:00Z');

describe('the price of a call', () => {
	it('charges fresh, cached and newly cached input each at its own price', () => {
		expect(price({ ...usage, cachedTokens: 600, cacheWriteTokens: 300 }, pricing, false, day)).toMatchObject({
			costMicros: 100 * 2 + 600 * 0.2 + 300 * 2.5 + 100 * 10,
			currency: 'USD',
			reportedBy: 'computed',
			price: { input: 2, output: 10, cachedInput: 0.2, cacheWrite: 2.5, date: '2026-12-01' },
		});
	});

	it('charges cached input in full when no price for it is known', () => {
		const plain = { input: 2, output: 10, date: '2026-12-01' } as never;
		expect(price({ ...usage, cachedTokens: 600, cacheWriteTokens: 300 }, plain, false, day).costMicros).toBe(3_000);
	});

	it('charges everything at the higher price only above the limit', () => {
		const tiered = { input: 2, output: 10, date: '2026-12-01', above: { inputTokens: 200_000, input: 4, output: 15 } } as never;
		expect(price({ inputTokens: 200_000, outputTokens: 10 }, tiered, false, day).costMicros).toBe(400_100);
		expect(price({ inputTokens: 200_001, outputTokens: 10 }, tiered, false, day).costMicros).toBe(800_154);
	});

	it('uses the price that was in force on the day', () => {
		const changed = { input: 4, output: 8, from: '2026-12-29', date: '2026-12-29', earlier: [{ input: 1, output: 2, date: '2026-01-01' }] } as never;
		expect(price(usage, changed, false, day).costMicros).toBe(4_800);
		expect(price(usage, changed, false, new Date('2026-12-28T23:59:59Z')).costMicros).toBe(1_200);
	});

	it('leaves the cost of the provider alone and claims none for a local or unknown model', () => {
		const reported = { ...usage, costMicros: 7, currency: 'USD' as const, reportedBy: 'provider' as const };
		expect(price(reported, pricing, false, day)).toBe(reported);
		expect(price(usage, pricing, true, day)).toEqual({ ...usage, local: true });
		expect(price(usage, undefined, false, day)).toEqual(usage);
		expect(price(usage, { input: 2, date: '2026-12-01' } as never, false, day)).toEqual(usage);
	});

	it('prices an unreported call from the estimate and says so', () => {
		expect(estimate(undefined, usage, pricing)).toMatchObject({ ...usage, costMicros: 3_000, reportedBy: 'estimated' });
		const reported = { ...usage, costMicros: 7, reportedBy: 'provider' as const, currency: 'USD' as const };
		expect(estimate(reported, { inputTokens: 9, outputTokens: 9 }, pricing)).toBe(reported);
		expect(estimate(undefined, usage, undefined)).toBeUndefined();
		expect(estimate(usage, usage, pricing, true)).toBe(usage);
	});
});

describe('what a provider reports', () => {
	const cache = { readTokens: ['usage.cached', 'usage.prompt_tokens_details.cached_tokens'], writeTokens: ['usage.written'] } as never;

	it('reads cached tokens from the first place that has them', () => {
		expect(tokens(usage, { usage: { prompt_tokens_details: { cached_tokens: 5 }, written: 6 } }, cache)).toEqual({ ...usage, cachedTokens: 5, cacheWriteTokens: 6 });
		expect(tokens(usage, null, cache)).toEqual(usage);
	});

	it('adds thinking to the output only when the provider counts it apart', () => {
		const report = (total: number) => ({ usage: { total_tokens: total, completion_tokens_details: { reasoning_tokens: 40 } } });
		expect(tokens(usage, report(1_100), undefined)).toEqual({ ...usage, reasoningTokens: 40 });
		expect(tokens(usage, report(1_140), undefined)).toEqual({ ...usage, outputTokens: 140, reasoningTokens: 40 });
	});

	it('takes a cost in dollars only when it is a real amount', () => {
		expect(tokens(usage, { cost: 0.0123 }, undefined, 'cost')).toMatchObject({ costMicros: 12_300, reportedBy: 'provider' });
		expect(tokens(usage, { cost: 0.0123 }, undefined, 'cost', true)).toMatchObject({ reportedBy: 'gateway' });
		for (const cost of [-1, Number.NaN, '3']) expect(tokens(usage, { cost }, undefined, 'cost')).toEqual(usage);
	});
});

describe('the price of a picture, a sound or a video', () => {
	it('adds up what was made', () => {
		expect(unitCost({ image: 0.04, second: 0.1, date: '2026-12-01' } as never, { images: 2, seconds: 3 }, day)).toBe(380_000);
		expect(unitCost({ characters: 15, date: '2026-12-01' } as never, { characters: 2_000 }, day)).toBe(30_000);
		expect(unitCost({ minute: 0.006, date: '2026-12-01' } as never, { minutes: 1.5 }, day)).toBe(9_000);
	});

	it('claims no cost when a part of it has no price', () => {
		expect(unitCost({ image: 0.04, date: '2026-12-01' } as never, { images: 1, seconds: 3 }, day)).toBeUndefined();
		expect(unitCost({ image: 0.04, date: '2026-12-01' } as never, { images: 0 }, day)).toBeUndefined();
		expect(unitCost(undefined, { images: 1 }, day)).toBeUndefined();
	});
});
