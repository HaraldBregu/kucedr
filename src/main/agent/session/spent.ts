import type { TaskUsage } from '../../tasks';
import { readUsageEvents } from './events';
import { totals } from './totals';
import { credits } from './credits';

export async function spent(
	root: string,
	sessionId: string,
	calls: number
): Promise<TaskUsage | undefined> {
	try {
		const events = await readUsageEvents(root, [sessionId]);
		const [total] = totals(events, 'chat');
		if ((total?.calls ?? 0) < calls) return undefined;
		return {
			tokens: total ? total.inputTokens + total.outputTokens : 0,
			costMicros: total?.costMicros ?? 0,
			unknownCalls: total?.unknownCalls ?? 0,
			credits: credits(events),
		};
	} catch {
		return undefined;
	}
}
