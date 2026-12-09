import type { AgentToolUse } from '../../../shared/agent_tools';
import { currentWorkspace } from '../../workspaces/current';
import { recordUse } from './record';

export function recordCoderUse(tool: string, decision: AgentToolUse['decision']): void {
	if (currentWorkspace().case) return;
	recordUse({
		time: new Date().toISOString(),
		principal: 'coder',
		tool,
		scope: 'external',
		resource: [],
		decision,
	});
}
