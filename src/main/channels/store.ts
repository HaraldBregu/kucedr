import path from 'node:path';
import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';

export interface ChannelRecord {
	enabled: boolean;
	// Who may write: sender id to the name it had when it was linked.
	links: Record<string, { name: string; since: string }>;
	// The chat of the main agent each conversation writes into.
	sessions: Record<string, string>;
	// The last message ids handled, so one delivered twice is answered once.
	seen: string[];
}

type Channels = { tools: string[]; channels: Record<string, ChannelRecord> };

let store: Store<Channels> | undefined;

export function channelStore(): Store<Channels> {
	store ??= openStore<Channels>({
		name: 'channels',
		cwd: path.resolve(userDataLocation(), 'settings'),
		accessPropertiesByDotNotation: false,
		defaults: { tools: [], channels: {} },
	});
	return store;
}
