import type {
	AgentToolConfiguration,
	AgentToolPermission,
	AgentToolScope,
} from '../../../shared/agent_tools';
import { applies } from './applies';
import { decide } from './decide';

export function inUse({
	principal,
	scope,
	grant,
	fallback,
	workspace,
}: {
	principal: string;
	scope: AgentToolScope;
	grant?: AgentToolConfiguration;
	fallback: AgentToolPermission;
	workspace: string;
}): 'timed' | 'standing' | undefined {
	if (grant?.permission !== 'allow' || !applies(grant, workspace)) return undefined;
	if (decide({ principal, scope, fallback, workspace }) === 'allow') return undefined;
	return grant.expiresAt ? 'timed' : 'standing';
}
