import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import { settingsLocation } from '../shared/settings_location';

export interface ChannelRecord {
	enabled: boolean;
	// Who may write: sender id to the name it had when it was linked, and the conversation it wrote the code in.
	links: Record<string, { name: string; since: string; conversation?: string }>;
	// The chat of the main agent each conversation writes into, and the chats /new ended, each with its conversation.
	sessions: Record<string, string>;
	ended?: Record<string, string>;
	// The last message ids handled, so one delivered twice is answered once.
	seen: string[];
}

type Channels = { tools: string[]; channels: Record<string, ChannelRecord> };

let store: Store<Channels> | undefined;

export function channelStore(): Store<Channels> {
	store ??= openStore<Channels>({
		name: 'channels',
		cwd: settingsLocation(),
		accessPropertiesByDotNotation: false,
		defaults: { tools: [], channels: {} },
	});
	return store;
}
