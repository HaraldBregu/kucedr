import type { AgentUsageEvent } from '../../../shared/agent_types';
import { loadProviders } from '../../models';

/** The Kucedr account tokens the calls spent: kucedr-ai charges one for each millionth of a dollar a call costs, rounded up. */
// ponytail: from the cost the app recorded, so a call kucedr-ai priced differently, or voice, which leaves no trace, is off.
export function credits(events: readonly AgentUsageEvent[]): number {
	const accounts = new Set(
		loadProviders()
			.filter((provider) => provider.authentication === 'account')
			.map((provider) => provider.id)
	);
	return events.reduce(
		(sum, event) => sum + (accounts.has(event.providerId) ? Math.ceil(event.costMicros ?? 0) : 0),
		0
	);
}
