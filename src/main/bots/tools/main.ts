import { executionScope } from '../../agent/execution/scope';
import { currentWorkspace } from '../../workspaces/current';
import { sessionBot } from '../session';

// Only the main agent leads the bots, from its own chats.
export function mainOnly(action: string): void {
	const scope = executionScope.getStore();
	if (scope?.source !== 'interactive' || sessionBot(currentWorkspace().sessions, scope.sessionId))
		throw new Error(`${action}: only the main chat can do this to a bot.`);
}
