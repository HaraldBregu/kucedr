import { turnStart } from '../runner/run_turn_start';
import { loadMessages, resolveStoredSessionId, sessionFolderName } from '../session';
import { sessionPath } from '../session/session_session_path';
import { storeTitle } from '../session/session_store_title';
import { traceCall } from '../session/trace';
import { writeMessagesFile } from '../session/session_write_messages';
import type { Config } from '../types';
import type { AgentCompactSessionResult } from '../../../shared/agent_types';
import type { MemoryRoute } from '../../../shared/memory_types';
import type { KeyedLimiter } from '../limiter';
import { retainedUser } from './retained';
import { summarize } from './summarize';
import { SESSION_MESSAGES_BACKUP_FILE, SESSION_MESSAGES_FILE } from '../session/session_types';
import { phrase } from '../../phrase';

export async function compactConversation(
	config: Config,
	sessionId: string,
	model: MemoryRoute | undefined,
	providerLimiter: KeyedLimiter
): Promise<AgentCompactSessionResult> {
	const root = config.workspace.sessions;
	const resolvedSessionId = resolveStoredSessionId(sessionId, root, 'main', config.workspace.id);
	const messages = loadMessages(config, resolvedSessionId, false);
	const retainFrom = turnStart(messages, retainedUser(messages, false));
	if (retainFrom === 0)
		return { status: 'not_needed', retainedMessages: messages.length, removedMessages: 0 };

	const previous = messages.slice(0, retainFrom);
	const retained = messages.slice(retainFrom).map(({ compaction, ...message }) => message);
	const summary = await summarize(previous, resolvedSessionId, model, providerLimiter, (event) =>
		traceCall(root, resolvedSessionId, event)
	);
	if (!summary.trim()) throw new Error(phrase('compactEmpty'));

	const next = [{ role: 'summary' as const, content: summary.trim() }, ...retained];
	const folder = sessionFolderName(resolvedSessionId);
	writeMessagesFile(
		sessionPath(root, folder, SESSION_MESSAGES_FILE),
		sessionPath(root, folder, SESSION_MESSAGES_BACKUP_FILE),
		`${JSON.stringify(next, null, '\t')}\n`
	);
	storeTitle(root, resolvedSessionId, next);
	return {
		status: 'compacted',
		retainedMessages: retained.length + 1,
		removedMessages: previous.length,
	};
}
