import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { sessionBot } from '../bots/session';
import { resolveWorkspace } from '../workspaces/resolve';
import { channelRecord } from './record';
import { channelSession } from './session';

/** The channel and conversation a chat's answers go to; none once the sender who reads them there was unlinked. A channel added to a
 * chat app reaches the phone only from its chats with the bot it talks to now, never from another bot's or the main agent's. */
export function channelReader(sessionId: string): { id: string; conversation: string } | undefined {
	const origin = channelSession(sessionId);
	if (!origin) return undefined;
	const { links, plugin, bot } = channelRecord(origin.id);
	// Every workspace keeps its chats in the same folder.
	if (plugin && (!bot || sessionBot(resolveWorkspace(DEFAULT_WORKSPACE).sessions, sessionId)?.id !== bot)) return undefined;
	// A link saved before it kept its conversation has none; a direct conversation of Telegram has its sender's id.
	const linked = Object.entries(links).some(([sender, link]) => (link.conversation ?? sender) === origin.conversation);
	return linked ? origin : undefined;
}
