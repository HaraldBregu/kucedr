import type { AgentToolConfiguration } from '../../../shared/agent_tools';

export function live(grant: AgentToolConfiguration, now = Date.now()): boolean {
	return (
		grant.permission !== 'allow' ||
		grant.expiresAt === undefined ||
		Date.parse(grant.expiresAt) > now
	);
}
