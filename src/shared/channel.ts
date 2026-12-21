/** How long a link code works. */
export const LINK_CODE_MS = 10 * 60_000;

/** The tools a channel's chat may be given: the core, media, skill, task and bot tools, and web search. */
export const CHANNEL_TOOLS: readonly string[] = ['read', 'write', 'edit', 'patch', 'bash', 'process', 'subagent', 'search_web', 'media', 'skill', 'task', 'bot'];

/** A sender allowed to write through a channel. */
export interface ChannelLink {
	readonly sender: string;
	readonly name: string;
	readonly since: string;
}

export interface ChannelSetting {
	readonly key: string;
	readonly title: string;
	readonly description?: string;
	readonly secret: boolean;
	readonly required: boolean;
	/** A value is saved; the value itself never reaches the renderer. */
	readonly set: boolean;
}

/** A chat app that reaches the main agent, from `<plugin>/channels/manifest.json`. */
export interface ChannelInfo {
	/** The plugin's id. */
	readonly id: string;
	readonly title: string;
	readonly description: string;
	readonly version: string;
	readonly hosts: readonly string[];
	/** Where the chat app explains how to get the settings. */
	readonly setup?: string;
	readonly settings: readonly ChannelSetting[];
	readonly enabled: boolean;
	readonly state: 'off' | 'starting' | 'ready' | 'error';
	/** The account the channel is connected as. */
	readonly account?: string;
	readonly error?: string;
	readonly links: readonly ChannelLink[];
}

export interface ChannelsState {
	/** The tools the agent has in a chat that comes from a channel; they run without asking. */
	readonly tools: readonly string[];
	readonly channels: readonly ChannelInfo[];
}

/** What a channel's script tells the app. */
export type ChannelEvent =
	| { type: 'ready'; account?: string }
	| { type: 'status'; state: 'starting' | 'error'; error?: string }
	| {
			type: 'message';
			id: string;
			conversation: { id: string; kind: 'direct' | 'group' };
			sender: { id: string; name?: string };
			text: string;
			/** When it was sent, in milliseconds. */
			at?: number;
	  };

/** What the app tells a channel's script. */
export type ChannelCommand =
	| { type: 'start'; settings: Record<string, string> }
	| { type: 'send'; conversation: string; text: string }
	| { type: 'stop' };
