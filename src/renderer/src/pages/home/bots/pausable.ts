import type { AgentSessionSummary } from '@shared/agent_types';

// Whether a bot's chat can be paused or resumed by itself: a terminal at work, or paused. One that waits for the user is at rest.
export function pausable({ program, needs, runStatus, paused }: AgentSessionSummary): boolean {
	return Boolean(program) && !needs && Boolean(runStatus || paused);
}
