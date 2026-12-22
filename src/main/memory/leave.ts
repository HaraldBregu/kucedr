import { loadMessagesBySessionId } from '../agent/session/session_load_messages_by_session_id';
import { workspaceSessions } from '../workspaces/sessions';
import type { Workspace } from '../workspaces/types';
import { memoryFor } from './for';

export async function leaveCase(from: Workspace, to: Workspace): Promise<void> {
	await memoryFor(to).disregard(
		workspaceSessions(from.sessions, from.id).map((id) => ({
			id,
			messages: loadMessagesBySessionId(id, from.sessions, false),
		}))
	);
}
