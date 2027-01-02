import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readUsageEvents } from '../../../../src/main/agent/session/events';
import { readRunInsights } from '../../../../src/main/agent/session/insights';
import { semanticRunEntry } from '../../../../src/main/agent/session/session_trace_entry';
import { totals } from '../../../../src/main/agent/session/totals';
import { price } from '../../../../src/main/models/adapters/llm/price';
import { tokens } from '../../../../src/main/models/adapters/llm/tokens';
import type { LlmUsage } from '../../../../src/main/models/adapters/llm/llm_types';
import type { AgentUsageEvent } from '../../../../src/shared/agent_types';
import type { ModelPricing } from '../../../../src/shared/model_types';

const id = '528530b2-a683-4439-a035-598a61dcbe60';
const pricing: ModelPricing = {
	date: '2026-12-01',
	url: 'https://example.com/pricing',
	input: 3,
	cachedInput: 0.3,
	cacheWrite: 3.75,
	output: 15,
};
const at = new Date('2026-12-10T12:00:00.000Z');
let root: string;
let sessions: string;

beforeEach(async () => {
	root = await mkdtemp(path.join(os.tmpdir(), 'kucedr-cost-'));
	sessions = path.join(root, 'sessions');
	await mkdir(path.join(sessions, id), { recursive: true });
});
afterEach(async () => rm(root, { recursive: true, force: true }));

function row(timestamp: string, event: Record<string, unknown>): string {
	return JSON.stringify({ timestamp, event: semanticRunEntry(event) });
}

async function record(rows: string[]): Promise<void> {
	await writeFile(path.join(sessions, id, 'run.jsonl'), rows.join('\n'));
}

it('prices a known model with known tokens to an exact total', () => {
	const usage = price(
		{ inputTokens: 12_000, cachedTokens: 8_000, cacheWriteTokens: 1_000, outputTokens: 2_500 },
		pricing,
		false,
		at
	);
	expect(usage).toMatchObject({
		costMicros: 3_000 * 3 + 8_000 * 0.3 + 1_000 * 3.75 + 2_500 * 15,
		currency: 'USD',
		reportedBy: 'computed',
		price: {
			input: 3,
			cachedInput: 0.3,
			cacheWrite: 3.75,
			output: 15,
			date: '2026-12-01',
			url: 'https://example.com/pricing',
		},
	});
	expect(usage.costMicros).toBe(52_650);
});

it('charges a cache hit less than a cache miss on the same prompt', () => {
	const miss = price({ inputTokens: 12_000, outputTokens: 500 }, pricing, false, at);
	const hit = price({ inputTokens: 12_000, cachedTokens: 10_000, outputTokens: 500 }, pricing, false, at);
	expect(miss.costMicros).toBe(43_500);
	expect(hit.costMicros).toBe(16_500);
	expect((miss.costMicros ?? 0) - (hit.costMicros ?? 0)).toBe(10_000 * (3 - 0.3));
});

it('sums a tool loop with three calls as three events', async () => {
	const calls: LlmUsage[] = [
		{ inputTokens: 1_000, outputTokens: 100 },
		{ inputTokens: 1_400, cachedTokens: 1_000, outputTokens: 200 },
		{ inputTokens: 1_900, cachedTokens: 1_400, outputTokens: 300 },
	];
	await record([
		row('2026-12-10T12:00:00.000Z', { type: 'run_started', runId: 'loop', providerId: 'example', model: 'known' }),
		...calls.map((usage, index) =>
			row(`2026-12-10T12:00:0${index + 1}.000Z`, { type: 'model_call_end', usage: price(usage, pricing, false, at) })
		),
		row('2026-12-10T12:00:09.000Z', { type: 'run_finished', result: { numTurns: 3 } }),
	]);
	const events = await readUsageEvents(sessions, [id]);
	expect(events.map((event) => event.costMicros)).toEqual([4_500, 4_500, 6_420]);
	expect(totals(events, 'message')).toEqual([
		{
			key: 'loop',
			calls: 3,
			unknownCalls: 0,
			inputTokens: 4_300,
			outputTokens: 600,
			cachedTokens: 2_400,
			cacheWriteTokens: 0,
			reasoningTokens: 0,
			costMicros: 15_420,
			currency: 'USD',
			precision: 'computed',
		},
	]);
	expect(totals(events, 'chat')[0]).toMatchObject({ key: id, costMicros: 15_420 });
	expect(await readRunInsights(sessions, id, 'loop')).toMatchObject({
		costUsd: 0.01542,
		costPrecision: 'computed',
		costPriceDate: '2026-12-01',
	});
});

it('reports a model absent from the table as unknown, not zero', async () => {
	const usage = price({ inputTokens: 1_000, outputTokens: 100 }, undefined, false, at);
	expect(usage).not.toHaveProperty('costMicros');
	expect(price({ inputTokens: 0, outputTokens: 0 }, pricing, false, at)).not.toHaveProperty('costMicros');
	await record([
		row('2026-12-10T12:00:00.000Z', { type: 'run_started', runId: 'absent', providerId: 'example', model: 'absent' }),
		row('2026-12-10T12:00:01.000Z', { type: 'model_call_end', usage }),
		row('2026-12-10T12:00:02.000Z', { type: 'run_finished', result: { numTurns: 1 } }),
		row('2026-12-10T12:01:00.000Z', { type: 'run_started', runId: 'local', providerId: 'ollama', model: 'local' }),
		row('2026-12-10T12:01:01.000Z', {
			type: 'model_call_end',
			usage: price({ inputTokens: 1_000, outputTokens: 100 }, undefined, true, at),
		}),
		row('2026-12-10T12:01:02.000Z', { type: 'run_finished', result: { numTurns: 1 } }),
	]);
	const [absent, local] = totals(await readUsageEvents(sessions, [id]), 'message');
	expect(absent).toMatchObject({ key: 'absent', precision: 'unknown', unknownCalls: 1, inputTokens: 1_000, outputTokens: 100 });
	expect(absent).not.toHaveProperty('costMicros');
	expect(local).toMatchObject({ key: 'local', precision: 'local', unknownCalls: 0, inputTokens: 1_000 });
	expect(local).not.toHaveProperty('costMicros');
	const insights = await readRunInsights(sessions, id, 'absent');
	expect(insights).toMatchObject({ costPrecision: 'unknown', inputTokens: 1_000, outputTokens: 100 });
	expect(insights).not.toHaveProperty('costUsd');
});

it('splits a month total across a price change', async () => {
	const changed: ModelPricing = {
		date: '2026-12-15',
		from: '2026-12-15',
		input: 2,
		output: 10,
		earlier: [{ date: '2026-12-01', input: 3, output: 15 }],
	};
	const usage = { inputTokens: 10_000, outputTokens: 1_000 };
	const days = ['2026-12-10T12:00:00.000Z', '2026-12-14T23:59:59.000Z', '2026-12-15T00:00:00.000Z', '2026-12-20T12:00:00.000Z'];
	await record([
		row('2026-12-10T11:00:00.000Z', { type: 'run_started', runId: 'month', providerId: 'example', model: 'known' }),
		...days.map((day) => row(day, { type: 'model_call_end', usage: price(usage, changed, false, new Date(day)) })),
	]);
	const byDay = totals(await readUsageEvents(sessions, [id]), 'day');
	expect(byDay.map((day) => [day.key, day.costMicros])).toEqual([
		['2026-12-10', 45_000],
		['2026-12-14', 45_000],
		['2026-12-15', 30_000],
		['2026-12-20', 30_000],
	]);
	expect(byDay.reduce((sum, day) => sum + (day.costMicros ?? 0), 0)).toBe(2 * 45_000 + 2 * 30_000);
	expect(price(usage, { ...changed, earlier: undefined }, false, new Date(days[0]))).not.toHaveProperty('costMicros');
});

it('adds up a month with hundreds of thousands of model calls, and does not freeze the app for it', () => {
	const event = {
		ts: '2026-12-10T12:00:00.000Z',
		sessionId: id,
		runId: 'run',
		providerId: 'example',
		modelId: 'known',
		inputTokens: 10,
		outputTokens: 1,
		cachedTokens: 0,
		cacheWriteTokens: 0,
		reasoningTokens: 0,
		costMicros: 2,
		currency: 'USD',
		reportedBy: 'computed',
	} as AgentUsageEvent;
	const started = Date.now();
	const [month] = totals([...Array<AgentUsageEvent>(200_000).fill(event), { ...event, reportedBy: 'provider' }], 'month');
	expect(month).toMatchObject({ key: '2026-12', calls: 200_001, inputTokens: 2_000_010, costMicros: 400_002, precision: 'computed' });
	expect(Date.now() - started).toBeLessThan(5_000);
});

it('keeps a gateway-reported cost and explains a difference from the computed figure', () => {
	const read = { inputTokens: 1_000, outputTokens: 500 };
	const computed = price(read, pricing, false, at);
	const matching = price(tokens(read, { usage: { cost: 0.0105 } }, undefined, 'usage.cost'), pricing, false, at);
	expect(computed.costMicros).toBe(10_500);
	expect(matching.costMicros).toBe(computed.costMicros);
	const marked = price(tokens(read, { usage: { cost: 0.011025 } }, undefined, 'usage.cost'), pricing, false, at);
	expect(marked).toMatchObject({ costMicros: 11_025, currency: 'USD', reportedBy: 'provider' });
	expect(marked).not.toHaveProperty('price');
	expect((marked.costMicros ?? 0) - (computed.costMicros ?? 0)).toBe(525);
});
