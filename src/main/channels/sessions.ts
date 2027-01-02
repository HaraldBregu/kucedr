import { channelStore } from './store';

/** The chats of the main agent that came from a channel, the ones /new ended included, each with its channel and the conversation that wrote last. */
export function channelSessions(): Map<string, { id: string; conversation: string }> {
	return new Map(
		Object.entries(channelStore().get('channels')).flatMap(([id, { sessions = {}, chats = {} }]) => [
			...Object.entries(sessions).map(([conversation, session]) => [session, { id, conversation }] as const),
			...Object.entries(chats).map(([session, conversation]) => [session, { id, conversation }] as const),
		])
	);
}
