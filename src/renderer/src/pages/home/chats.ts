import type { AgentSessionSummary } from '@/lib/compat';

// The home sidebar's chats: the main ones, then the channel chats of the other workspaces.
export function listChats(): Promise<AgentSessionSummary[]> {
	return Promise.all([window.agent.listSessions(), window.agent.listSessions(false, true)]).then(([main, elsewhere]) => [...main, ...elsewhere]);
}
