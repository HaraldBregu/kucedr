import type { TaskUsage } from '../../tasks';
import { readUsageEvents } from './events';
import { totals } from './totals';

export async function spent(
	root: string,
	sessionId: string,
	calls: number
): Promise<TaskUsage | undefined> {
	try {
		const [total] = totals(await readUsageEvents(root, [sessionId]), 'chat');
		if ((total?.calls ?? 0) < calls) return undefined;
		return {
			tokens: total ? total.inputTokens + total.outputTokens : 0,
			costMicros: total?.costMicros ?? 0,
			unknownCalls: total?.unknownCalls ?? 0,
		};
	} catch {
		return undefined;
	}
}
