import type { AgentToolUse } from '../../../shared/agent_tools';
import type { Workspace } from '../../workspaces/types';
import { recordUse } from './record';

export function recordCoderUse(
	workspace: Workspace | undefined,
	tool: string,
	decision: AgentToolUse['decision']
): void {
	if (!workspace || workspace.case) return;
	recordUse({
		time: new Date().toISOString(),
		principal: 'coder',
		tool,
		scope: 'external',
		resource: [],
		decision,
	});
}
