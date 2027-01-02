import type Store from 'electron-store';
import type { ChatHarness } from '../../shared/coding_types';
import { openStore } from '../shared/open_store';
import { settingsLocation } from '../shared/settings_location';

export interface ChannelRecord {
	// The plugin of a channel added after its first one, whose record is kept under the plugin's id; a removed one keeps its chats.
	plugin?: string;
	removed?: boolean;
	// The account it last connected as.
	account?: string;
	enabled: boolean;
	// Who may write: sender id to the name it had when it was linked, the conversation it wrote in last, whether that is a group, and
	// the direct one it wrote in last. A link saved before the last two has neither until its next message.
	links: Record<string, { name: string; since: string; conversation?: string; group?: boolean; direct?: string }>;
	// The one chat everyone linked writes into, the workspace it works in, its chats in sealed cases by workspace, and every chat
	// it wrote into with the conversation that wrote last. sessions: the chats up to 1.3.0, by conversation.
	session?: string;
	workspace?: string;
	cases?: Record<string, string>;
	chats?: Record<string, string>;
	sessions?: Record<string, string>;
	// The last message ids handled, so one delivered twice is answered once.
	seen: string[];
	// What its chat runs with: the built-in tools it goes without, the skills it may load and the MCP tools it may use; unset, all.
	without?: string[];
	skills?: string[];
	mcp?: string[];
	// What answers in its chat: a model, unset the default one, or a coding agent in its place.
	model?: { providerId: string; modelId: string };
	harness?: ChatHarness;
	// An added channel's bot: its chat is a chat of that bot, which answers in place of the main agent.
	bot?: string;
}

type Channels = { channels: Record<string, ChannelRecord> };

let store: Store<Channels> | undefined;

export function channelStore(): Store<Channels> {
	store ??= openStore<Channels>({
		name: 'channels',
		cwd: settingsLocation(),
		accessPropertiesByDotNotation: false,
		defaults: { channels: {} },
	});
	return store;
}
