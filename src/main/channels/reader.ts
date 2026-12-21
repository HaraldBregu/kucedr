import { channelRecord } from './record';
import { channelSession } from './session';

/** The channel and conversation a chat's answers go to; none once the sender who reads them there was unlinked. */
export function channelReader(sessionId: string): { id: string; conversation: string } | undefined {
	const origin = channelSession(sessionId);
	if (!origin) return undefined;
	// A link saved before it kept its conversation has none; a direct conversation of Telegram has its sender's id.
	const linked = Object.entries(channelRecord(origin.id).links).some(([sender, link]) => (link.conversation ?? sender) === origin.conversation);
	return linked ? origin : undefined;
}
