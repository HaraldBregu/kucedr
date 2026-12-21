import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { sessionChannel } from '../agent/session/session_channel';
import { resolveWorkspace } from '../workspaces/resolve';
import { channelStore } from './store';

/** The channel and conversation a chat of the main agent belongs to, when it came from a channel; one that /new replaced keeps them in its own record. */
export function channelSession(sessionId: string): { id: string; conversation: string } | undefined {
	for (const [id, record] of Object.entries(channelStore().get('channels')))
		for (const [conversation, session] of Object.entries(record.sessions))
			if (session === sessionId) return { id, conversation };
	return sessionChannel(resolveWorkspace(DEFAULT_WORKSPACE).sessions, sessionId);
}
