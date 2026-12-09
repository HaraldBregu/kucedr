import type {
	AgentToolConfiguration,
	AgentToolPermission,
	AgentToolScope,
} from '../../../shared/agent_tools';
import { applies } from './applies';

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
	workspace = '',
	now = Date.now(),
}: {
	principal: string;
	scope: AgentToolScope;
	grant?: AgentToolConfiguration;
	fallback?: AgentToolPermission;
	workspace?: string;
	now?: number;
}): AgentToolPermission {
	if (grant && applies(grant, workspace, now)) return grant.permission;
	const baseline =
		(Object.hasOwn(BASELINES, principal) ? BASELINES[principal][scope] : undefined) ??
		(scope === 'read' ? 'ask' : 'deny');
	return ORDER[Math.max(ORDER.indexOf(baseline), ORDER.indexOf(fallback))];
}
