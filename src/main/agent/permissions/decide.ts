import type {
	AgentToolConfiguration,
	AgentToolPermission,
	AgentToolScope,
} from '../../../shared/agent_tools';
import { live } from './live';

const ORDER: AgentToolPermission[] = ['allow', 'ask', 'deny'];
const BASELINES: Record<string, Record<AgentToolScope, AgentToolPermission>> = {
	chat: { read: 'allow', write: 'allow', external: 'allow', spend: 'allow' },
	voice: { read: 'allow', write: 'ask', external: 'ask', spend: 'ask' },
	tasks: { read: 'allow', write: 'allow', external: 'allow', spend: 'allow' },
};

export function decide({
	principal,
	scope,
	grant,
	fallback = 'allow',
	now = Date.now(),
}: {
	principal: string;
	scope: AgentToolScope;
	grant?: AgentToolConfiguration;
	fallback?: AgentToolPermission;
	now?: number;
}): AgentToolPermission {
	if (grant && live(grant, now)) return grant.permission;
	const baseline =
		(Object.hasOwn(BASELINES, principal) ? BASELINES[principal][scope] : undefined) ??
		(scope === 'read' ? 'ask' : 'deny');
	return ORDER[Math.max(ORDER.indexOf(baseline), ORDER.indexOf(fallback))];
}
