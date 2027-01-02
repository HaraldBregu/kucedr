import type { TerminalCreateRequest } from '../../shared/terminal';
import { sessionBot } from '../bots/session';
import { workspaceScope } from '../workspaces/scope';

// The workspace a shell ends with when it is removed, which is that of the window that starts it; none for a bot chat's program or
// shell, which end with their bot.
export function shellWorkspace({ id, program, session }: TerminalCreateRequest): string | undefined {
	const workspace = workspaceScope.getStore();
	return workspace && session && !program && !sessionBot(workspace.sessions, id) ? workspace.id : undefined;
}
