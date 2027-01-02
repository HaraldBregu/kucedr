import { channelSessions } from './sessions';

/** The channel and conversation a chat of the main agent belongs to, when it came from a channel. */
export function channelSession(sessionId: string): { id: string; conversation: string } | undefined {
	return channelSessions().get(sessionId);
}
