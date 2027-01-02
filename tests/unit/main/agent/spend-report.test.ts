import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { credits } from '../../../../src/main/agent/session/credits';
import { readUsageEvents } from '../../../../src/main/agent/session/events';
import { readSpendReport } from '../../../../src/main/agent/session/spend_report';
import { spent } from '../../../../src/main/agent/session/spent';
import { summary } from '../../../../src/main/agent/session/summary';
import type { AgentSessionSummary } from '../../../../src/shared/agent_types';

let root: string;
const at = (day: number, month = 12): string => `2026-${month}-${String(day).padStart(2, '0')}T10:00:00.000Z`;
const row = (timestamp: string, event: Record<string, unknown>): string => JSON.stringify({ timestamp, event });
const start = (timestamp: string, providerId = 'openai'): string => row(timestamp, { type: 'run_started', runId: timestamp, providerId, model: 'm' });
const end = (timestamp: string): string => row(timestamp, { type: 'run_finished', result: {} });
const used = (timestamp: string, usage: Record<string, unknown>, more: Record<string, unknown> = {}): string =>
	row(timestamp, { type: 'model_call_end', ...more, usage: { inputTokens: 100, outputTokens: 10, ...usage } });

function chat(title: string, rows: string[]): AgentSessionSummary {
	const id = randomUUID();
	fs.mkdirSync(path.join(root, id));
	fs.writeFileSync(path.join(root, id, 'run.jsonl'), rows.join('\n'));
	return { id, title } as AgentSessionSummary;
}

beforeEach(() => (root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-spend-'))));
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

it('adds up what runs cost by month, provider and chat', async () => {
	const first = chat('First', [
		start(at(1)),
		used(at(1), { costMicros: 1_000_000, reportedBy: 'provider' }),
		used(at(1), { costMicros: 500_000, reportedBy: 'provider' }),
		end(at(1)),
		start(at(2, 11), 'anthropic'),
		used(at(2, 11), { costMicros: 250_000, reportedBy: 'computed' }),
		end(at(2, 11)),
	]);
	const second = chat('Second', [start(at(3)), used(at(3), { costMicros: 2_000_000, reportedBy: 'provider' }), row(at(3), { type: 'run_error', message: 'x' })]);
	expect(await readSpendReport(root, [first, second, { id: randomUUID(), title: 'Never run' } as AgentSessionSummary])).toEqual({
		totalCostUsd: 3.75,
		reportedRunCount: 2,
		estimatedRunCount: 1,
		byMonth: [
			{ month: '2026-12', costUsd: 3.5, runCount: 2 },
			{ month: '2026-11', costUsd: 0.25, runCount: 1 },
		],
		byProvider: [
			{ providerId: 'openai', costUsd: 3.5, inputTokens: 300, outputTokens: 30, runCount: 2 },
			{ providerId: 'anthropic', costUsd: 0.25, inputTokens: 100, outputTokens: 10, runCount: 1 },
		],
		bySession: [
			{ sessionId: second.id, title: 'Second', costUsd: 2, inputTokens: 100, outputTokens: 10, runCount: 1 },
			{ sessionId: first.id, title: 'First', costUsd: 1.75, inputTokens: 300, outputTokens: 30, runCount: 2 },
		],
	});
});

it('counts what a run spent on other models under their provider, without counting it as a run', async () => {
	const session = chat('Media', [
		start(at(1)),
		used(at(1), { costMicros: 100_000 }, { purpose: 'media', providerId: 'fal' }),
		used(at(1), { costMicros: 200_000 }, { purpose: 'subagent' }),
		used(at(1), { costMicros: 300_000 }, { purpose: 'chat' }),
		end(at(1)),
		used(at(2), { costMicros: 400_000 }, { purpose: 'voice', providerId: 'kucedr' }),
		used(at(2), { costMicros: 9_000_000 }),
	]);
	const report = await readSpendReport(root, [session]);
	expect(report.totalCostUsd).toBeCloseTo(1);
	expect(report.reportedRunCount).toBe(1);
	expect(report.byProvider.map(({ providerId, costUsd, runCount }) => [providerId, costUsd, runCount])).toEqual([
		['openai', 0.5, 1],
		['kucedr', 0.4, 0],
		['fal', 0.1, 0],
	]);
});

it('shows the tokens of calls nobody gave a cost for, and no cost', async () => {
	const session = chat('Local', ['not json', start(at(1), 'ollama'), used(at(1), {}), row(at(1), { type: 'model_call_end' }), end(at(1))]);
	const report = await readSpendReport(root, [session]);
	expect(report).toMatchObject({ totalCostUsd: 0, reportedRunCount: 0, byMonth: [] });
	expect(report.byProvider).toEqual([{ providerId: 'ollama', costUsd: 0, inputTokens: 100, outputTokens: 10, runCount: 0 }]);
});

it('counts what a run cost that the app was closed in the middle of', async () => {
	const session = chat('Cut off', [start(at(1)), used(at(1), { costMicros: 3_000_000 }), start(at(2)), used(at(2), { costMicros: 1_000_000 }), end(at(2))]);
	const { months } = summary(await readUsageEvents(root, [session.id]), new Map());
	expect(months[0].total.costMicros).toBe(4_000_000);
	expect((await readSpendReport(root, [session])).totalCostUsd).toBe(4);
	const last = chat('Cut off at the end', [start(at(3)), used(at(3), { costMicros: 5_000_000 })]);
	expect(await readSpendReport(root, [last])).toMatchObject({ totalCostUsd: 5, bySession: [{ costUsd: 5, runCount: 1 }] });
});

it('counts Kucedr tokens for calls through the Kucedr account alone, each rounded up', async () => {
	const session = chat('Mixed', [
		start(at(1), 'kucedr'),
		used(at(1), { costMicros: 1.2 }),
		used(at(1), { costMicros: 7 }, { providerId: 'openai' }),
		used(at(1), {}),
		used(at(1), { costMicros: 3 }, { purpose: 'voice', providerId: 'kucedr' }),
	]);
	expect(credits(await readUsageEvents(root, [session.id]))).toBe(5);
});

it('says what a background task spent, and nothing when a call of it is not written down', async () => {
	const session = chat('Task', [start(at(1), 'kucedr'), used(at(1), { costMicros: 10 }), used(at(1), {}), end(at(1))]);
	expect(await spent(root, session.id, 2)).toEqual({ tokens: 220, costMicros: 10, unknownCalls: 1, credits: 10 });
	expect(await spent(root, session.id, 3)).toBeUndefined();
	expect(await spent(root, randomUUID(), 0)).toEqual({ tokens: 0, costMicros: 0, unknownCalls: 0, credits: 0 });
	expect(await spent(root, randomUUID(), 1)).toBeUndefined();
});
