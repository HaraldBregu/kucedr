import type { ChatHarness } from './coding_types';

/** How long a link code works. */
export const LINK_CODE_MS = 10 * 60_000;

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

/** A chat app that reaches the main agent, or a bot, from `<plugin>/channels/manifest.json`. */
export interface ChannelInfo {
	/** The plugin's id for its first channel, `<plugin>:<random>` for one added to it. */
	readonly id: string;
	readonly plugin: string;
	readonly title: string;
	readonly description: string;
	readonly version: string;
	readonly hosts: readonly string[];
	/** Where the chat app explains how to get the settings. */
	readonly setup?: string;
	readonly settings: readonly ChannelSetting[];
	readonly enabled: boolean;
	readonly state: 'off' | 'starting' | 'ready' | 'error';
	/** The account the channel is connected as, or last was. */
	readonly account?: string;
	/** While connected: the chat app's page that adds the account to a group or server. */
	readonly invite?: string;
	readonly error?: string;
	readonly links: readonly ChannelLink[];
	readonly picks: ChannelPicks;
	/** A channel added to a chat app talks to this bot in place of the main agent; none picked, or deleted, it answers nobody. */
	readonly bot?: ChannelBot;
}

/** A bot a channel can talk to, with the name of its workspace. */
export interface ChannelBot {
	readonly id: string;
	readonly name: string;
	readonly workspace: string;
}

/** What a channel's chat runs with: the built-in tools it goes without, the skills it may load and the MCP tools it may use; unset, all.
 * model: the model it answers on, unset the default one; harness: the coding agent that answers in place of a model. */
export interface ChannelPicks {
	readonly without?: readonly string[];
	readonly skills?: readonly string[];
	readonly mcp?: readonly string[];
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly harness?: ChatHarness;
}

export interface ChannelsState {
	readonly channels: readonly ChannelInfo[];
	/** Every bot an added channel can talk to. */
	readonly bots: readonly ChannelBot[];
}

/** What a channel's script tells the app. */
export type ChannelEvent =
	| { type: 'ready'; account?: string; invite?: string }
	| { type: 'status'; state: 'starting' | 'error'; error?: string }
	/** Where the account can post without anyone writing there first, such as Discord server channels; sent again when it changes. */
	| { type: 'places'; places: { id: string; name: string; group?: string }[] }
	| {
			type: 'message';
			id: string;
			conversation: { id: string; kind: 'direct' | 'group' };
			sender: { id: string; name?: string };
			text: string;
			/** When it was sent, in milliseconds. */
			at?: number;
			/** The sender passed the text on from someone else. */
			forwarded?: boolean;
	  };

/** What the app tells a channel's script. */
export type ChannelCommand =
	| { type: 'start'; settings: Record<string, string> }
	/** reply: the id of the message it answers. */
	| { type: 'send'; conversation: string; text: string; reply?: string }
	/** Shows that an answer is being written; sent again every few seconds while it is. */
	| { type: 'typing'; conversation: string }
	/** The commands a conversation's menu shows in the chat app; none takes the menu away. */
	| { type: 'menu'; conversation: string; commands: { command: string; description: string }[] }
	| { type: 'stop' };
