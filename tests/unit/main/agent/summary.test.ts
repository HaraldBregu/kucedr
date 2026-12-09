import { summary } from '../../../../src/main/agent/session/summary';
import { estimate } from '../../../../src/main/models/adapters/llm/estimate';
import { tokens } from '../../../../src/main/models/adapters/llm/tokens';
import { external } from '../../../../src/shared/external';
import { spendCsv } from '../../../../src/shared/spend_csv';
import type { AgentUsageEvent } from '../../../../src/shared/agent_types';
import type { CodingActivitySession } from '../../../../src/shared/coding_types';

const call = (ts: string, extra: Partial<AgentUsageEvent> = {}): AgentUsageEvent => ({
	sessionId: 'a',
	providerId: 'p',
	modelId: 'm',
	ts,
	inputTokens: 100,
	outputTokens: 10,
	cachedTokens: 0,
	cacheWriteTokens: 0,
	reasoningTokens: 0,
	...extra,
});

describe('monthly summary', () => {
	const events = [
		call('2026-11-30T23:00:00Z', { costMicros: 1000, currency: 'USD', reportedBy: 'computed' }),
		call('2026-12-01T01:00:00Z', { costMicros: 2000, currency: 'USD', reportedBy: 'provider' }),
		call('2026-12-02T01:00:00Z', { sessionId: 'b', modelId: 'n' }),
	];

	it('splits by month and keeps unknown apart from zero', () => {
		const { months } = summary(events, new Map([['a', 'First']]));
		expect(months.map((item) => item.month)).toEqual(['2026-12', '2026-11']);
		const [december, november] = months;
		expect(november.total).toMatchObject({ costMicros: 1000, precision: 'computed', unknownCalls: 0 });
		expect(december.total).toMatchObject({ costMicros: 2000, precision: 'unknown', unknownCalls: 1 });
		expect(december.models.map((item) => item.key)).toEqual(['p/m', 'p/n']);
		expect(december.models[1].costMicros).toBeUndefined();
		expect(december.chats.map((item) => item.title)).toEqual(['First', '']);
	});

	it('writes unknown costs blank and external usage without a cost', () => {
		const sessions = [
			{ workspaceId: 'w', harness: 'Claude', startedAt: '2026-12-03T00:00:00Z', usage: { inputTokens: 5, outputTokens: 2, cost: 9 } },
			{ workspaceId: 'x', harness: 'Claude', startedAt: '2026-12-03T00:00:00Z', usage: { inputTokens: 7, outputTokens: 1 } },
		] as unknown as CodingActivitySession[];
		const outside = external(sessions, 'w');
		expect(outside).toEqual([{ month: '2026-12', harness: 'Claude', sessions: 1, inputTokens: 5, outputTokens: 2 }]);
		const lines = spendCsv(summary(events, new Map()), outside).split('\n');
		expect(lines.find((line) => line.startsWith('2026-12,model,p/n'))).toMatch(/,,unknown$/);
		expect(lines.at(-1)).toBe('2026-12,external,Claude,1,0,5,2,0,0,0,,external');
	});
});

describe('cost marks', () => {
	const pricing = { date: '2026-12-01', input: 3, output: 15 };

	it('marks a manifest gateway cost as gateway, otherwise provider', () => {
		const usage = { inputTokens: 1, outputTokens: 1 };
		const source = { usage: { cost: 0.5 } };
		expect(tokens(usage, source, undefined, 'usage.cost', true).reportedBy).toBe('gateway');
		expect(tokens(usage, source, undefined, 'usage.cost').reportedBy).toBe('provider');
	});

	it('prices unreported usage from the estimate and marks it estimated', () => {
		const result = estimate({}, { inputTokens: 1_000_000, outputTokens: 0 }, pricing);
		expect(result).toMatchObject({ costMicros: 3_000_000, reportedBy: 'estimated' });
		expect(estimate({}, { inputTokens: 10, outputTokens: 1 }, undefined)).toEqual({});
		expect(estimate({ costMicros: 5, reportedBy: 'provider' }, { inputTokens: 10, outputTokens: 1 }, pricing)?.reportedBy).toBe('provider');
	});
});
