import type { AgentToolConfiguration } from '../../../shared/agent_tools';
import { live } from './live';

export function applies(grant: AgentToolConfiguration, workspace: string, now = Date.now()): boolean {
	return live(grant, now) && (grant.workspace === undefined || grant.workspace === workspace);
}
