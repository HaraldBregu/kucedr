import type { AgentToolScope } from '../../../shared/agent_tools';
import type { ToolCapability } from '../execution/capability';

const SCOPES: Record<string, AgentToolScope> = {
	read: 'read',
	write: 'write',
	persistence: 'write',
	execute: 'external',
	external: 'external',
	sensor: 'external',
	paid: 'spend',
};
const ORDER: AgentToolScope[] = ['read', 'write', 'external', 'spend'];

export function capabilityScope(capability: ToolCapability | undefined): AgentToolScope {
	if (!capability || capability.effects.length === 0) return 'spend';
	return ORDER[
		Math.max(
			...capability.effects.map((effect) =>
				Object.hasOwn(SCOPES, effect) ? ORDER.indexOf(SCOPES[effect]) : ORDER.length - 1
			)
		)
	];
}
