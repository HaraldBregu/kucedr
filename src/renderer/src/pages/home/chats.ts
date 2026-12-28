import type { AgentSessionSummary } from '@/lib/compat';

// The home sidebar's chats: the main ones, then the chats the assistant's background tasks ran in.
export function listChats(): Promise<AgentSessionSummary[]> {
	return Promise.all([window.agent.listSessions(), window.agent.listSessions(true)]).then(([main, all]) => [
		...main,
		...all.filter((session) => session.category === 'task' && !session.bot),
	]);
}
