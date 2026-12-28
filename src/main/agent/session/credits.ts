import type { AgentUsageEvent } from '../../../shared/agent_types';
import { loadProviders } from '../../models';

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
