import type { AgentSpendSummary, AgentUsageEvent } from '../../../shared/agent_types';
import { totals } from './totals';

/** Month by month totals of model calls, in total, per provider/model and per chat. */
export function summary(
	events: readonly AgentUsageEvent[],
	titles: ReadonlyMap<string, string>
): AgentSpendSummary {
	return {
		months: totals(events, 'month')
			.map((total) => {
				const calls = events.filter((event) => event.ts.slice(0, 7) === total.key);
				return {
					month: total.key,
					total,
					models: totals(calls, 'model'),
					chats: totals(calls, 'chat').map((chat) => ({ ...chat, title: titles.get(chat.key) ?? '' })),
				};
			})
			.sort((left, right) => right.month.localeCompare(left.month)),
	};
}
