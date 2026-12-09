import type { AgentSpendSummary, AgentUsageTotal } from './agent_types';
import type { ExternalUsage } from './external';

const field = (value: string | number): string => {
	const text = /^[=+\-@]/.test(String(value)) ? `'${value}` : String(value);
	return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The monthly summary as CSV: unknown costs stay blank and external usage has no cost column value. */
export function spendCsv(summary: AgentSpendSummary, external: readonly ExternalUsage[]): string {
	const rows: (string | number)[][] = [
		[
			'month',
			'scope',
			'name',
			'calls',
			'unknown_calls',
			'input_tokens',
			'output_tokens',
			'cached_tokens',
			'cache_write_tokens',
			'reasoning_tokens',
			'cost_usd',
			'precision',
		],
	];
	const row = (month: string, scope: string, name: string, total: AgentUsageTotal): void => {
		rows.push([
			month,
			scope,
			name,
			total.calls,
			total.unknownCalls,
			total.inputTokens,
			total.outputTokens,
			total.cachedTokens,
			total.cacheWriteTokens,
			total.reasoningTokens,
			total.costMicros === undefined ? '' : (total.costMicros / 1_000_000).toFixed(6),
			total.precision,
		]);
	};
	for (const { month, total, models, chats } of summary.months) {
		row(month, 'month', month, total);
		for (const model of models) row(month, 'model', model.key, model);
		for (const chat of chats) row(month, 'chat', chat.title || chat.key, chat);
	}
	for (const item of external)
		rows.push([item.month, 'external', item.harness, item.sessions, 0, item.inputTokens, item.outputTokens, 0, 0, 0, '', 'external']);
	return rows.map((cells) => cells.map(field).join(',')).join('\n');
}
