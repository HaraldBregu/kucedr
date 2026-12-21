import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readUsageEvents } from '../../../../src/main/agent/session/events';
import { semanticRunEntry } from '../../../../src/main/agent/session/session_trace_entry';
import { totals } from '../../../../src/main/agent/session/totals';
import { price } from '../../../../src/main/models/adapters/llm/price';
import { rates } from '../../../../src/main/models/adapters/llm/rates';
import type { ModelPriceOverride, ModelPricing } from '../../../../src/shared/model_types';

const getPriceOverride = jest.fn<ModelPriceOverride | null, [string, string]>();
const pricing = jest.fn<ModelPricing | undefined, []>();
jest.mock('../../../../src/main/settings_store', () => ({
	getPriceOverride: (providerId: string, modelId: string) => getPriceOverride(providerId, modelId),
}));
jest.mock('../../../../src/main/models/adapters/llm/metadata', () => ({
	metadata: () => {
		const value = pricing();
		return value && { pricing: value };
	},
}));

const id = '0b8f4b55-8d41-4f63-9d8e-0b0b1f0c3a1e';
const manifest: ModelPricing = { date: '2026-12-01', input: 3, output: 15 };
const override: ModelPriceOverride = { date: '2026-12-10', input: 1, output: 5 };
const usage = { inputTokens: 10_000, outputTokens: 1_000 };
const at = new Date('2026-12-10T12:00:00.000Z');

beforeEach(() => {
	getPriceOverride.mockReturnValue(null);
	pricing.mockReturnValue(manifest);
});

function cost(): ReturnType<typeof price> {
	const { pricing: rows, source } = rates('example', 'known', at);
	return price(usage, rows, false, at, source);
}

it('prefers a provider-reported cost over an override', () => {
	getPriceOverride.mockReturnValue(override);
	const { pricing: rows, source } = rates('example', 'known', at);
	expect(price({ ...usage, costMicros: 42, reportedBy: 'provider' }, rows, false, at, source)).toMatchObject({
		costMicros: 42,
		reportedBy: 'provider',
	});
});

it('prefers an override over the manifest price and marks it', () => {
	getPriceOverride.mockReturnValue(override);
	expect(cost()).toMatchObject({ costMicros: 15_000, reportedBy: 'override', price: { input: 1, date: '2026-12-10' } });
});

it('uses the manifest price before an override takes effect', () => {
	getPriceOverride.mockReturnValue({ ...override, from: '2026-12-11' });
	expect(cost()).toMatchObject({ costMicros: 45_000, reportedBy: 'computed' });
});

it('leaves a call unknown without an override or a manifest price', () => {
	pricing.mockReturnValue(undefined);
	expect(cost()).not.toHaveProperty('costMicros');
});

it('keeps stored costs when an override is saved later', async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), 'kucedr-override-'));
	try {
		const sessions = path.join(root, 'sessions');
		await mkdir(path.join(sessions, id), { recursive: true });
		const line = (timestamp: string, event: Record<string, unknown>): string =>
			JSON.stringify({ timestamp, event: semanticRunEntry(event) });
		await writeFile(
			path.join(sessions, id, 'run.jsonl'),
			[
				line('2026-12-10T12:00:00.000Z', { type: 'run_started', runId: 'past', providerId: 'example', model: 'known' }),
				line('2026-12-10T12:00:01.000Z', { type: 'model_call_end', usage: cost() }),
			].join('\n')
		);
		getPriceOverride.mockReturnValue(override);
		const events = await readUsageEvents(sessions, [id]);
		expect(events[0]).toMatchObject({ costMicros: 45_000, reportedBy: 'computed', price: { input: 3 } });
		expect(totals([...events, { ...events[0], ...cost() }], 'month')[0]).toMatchObject({
			costMicros: 60_000,
			precision: 'override',
		});
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
