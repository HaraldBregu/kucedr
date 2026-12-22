import { randomUUID } from 'node:crypto';
import { sessionWorkspace } from '../agent/session/session_session_workspace';
import { resolveWorkspace } from '../workspaces/resolve';
import { channelRecord } from './record';
import { channelSession } from './session';

export function channelCase(sessionId: string, workspaceId: string): string {
	const workspace = resolveWorkspace(workspaceId);
	if (!workspace.case || sessionWorkspace(workspace.sessions, sessionId) === workspaceId) return sessionId;
	const channel = channelSession(sessionId);
	if (!channel) return sessionId;
	let chat = '';
	channelRecord(channel.id, (next) => {
		chat = (next.cases ??= {})[workspaceId] ??= randomUUID();
		(next.chats ??= {})[chat] ??= channel.conversation;
	});
	return chat;
}
