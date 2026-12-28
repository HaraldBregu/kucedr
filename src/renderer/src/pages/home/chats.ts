import type { AgentSessionSummary } from '@/lib/compat';

// The home sidebar's chats: the main ones, the chats the assistant's background tasks ran in, then the channel and task chats of the
// other workspaces.
export function listChats(): Promise<AgentSessionSummary[]> {
	return Promise.all([window.agent.listSessions(), window.agent.listSessions(true), window.agent.listSessions(false, true)]).then(
		([main, all, elsewhere]) => [...main, ...all.filter((session) => session.category === 'task' && !session.bot), ...elsewhere]
	);
}
