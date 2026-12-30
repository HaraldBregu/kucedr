import type { AgentSessionSummary } from '../../shared/agent_types';
import { pruneUses } from '../agent/permissions/prune';
import { getChatRetention } from './state';

interface Sessions {
	listSessions(category: 'all'): AgentSessionSummary[];
	deleteSession(sessionId: string): Promise<void>;
}

// Sweeps the workspace it runs in; the hourly run goes through all of them.
export async function sweepChats(sessions: Sessions, now = Date.now()): Promise<number> {
	const days = getChatRetention();
	if (!days) return 0;
	const cutoff = now - days * 24 * 60 * 60 * 1000;
	pruneUses(cutoff);
	// A shell, and a program the app has heard no turn of, such as OpenCode 2, can be in use all the same.
	const unheard = ({ program, lastMessageAtMs }: AgentSessionSummary): boolean =>
		program === 'shell' || Boolean(program && lastMessageAtMs === undefined);
	const expired = sessions
		.listSessions('all')
		.filter(
			(session) =>
				!session.pinned &&
				!session.runStatus &&
				!session.paused &&
				!unheard(session) &&
				((session.program ? session.updatedAtMs : session.lastMessageAtMs) ?? session.createdAtMs) < cutoff
		);
	for (const session of expired) await sessions.deleteSession(session.id);
	return expired.length;
}
