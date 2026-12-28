import type { BotSplit } from '../bot_splits';

export const CHANNELS_SPLITS: readonly BotSplit[] = [
	{
		id: 'channel_list',
		of: 'channels',
		fixed: { action: 'list' },
		fields: [],
		required: [],
		label: 'List channels',
		editor: 'Lists the chat apps the user reaches the app from, with their state.',
		description:
			'Returns the chat apps (channels, such as Telegram) the user reaches this app from, each with its id, chat app, account and state (off, starting, ready or error).',
	},
	{
		id: 'channel_state',
		of: 'channels',
		fixed: { action: 'state' },
		fields: ['channel'],
		required: ['channel'],
		label: 'Channel state',
		editor: 'Shows one channel: its state and the people linked to it.',
		description:
			'Returns channel (an id from channel_list) whole: whether it is switched on, its state and error, and the people linked to it with the conversation each writes from.',
	},
	{
		id: 'channel_send',
		of: 'channels',
		fixed: { action: 'send' },
		fields: ['channel', 'conversation', 'text'],
		required: ['channel', 'text'],
		label: 'Send to channel',
		editor: 'Sends a message to a person linked to a channel.',
		description:
			'Sends text to a person linked to channel (an id from channel_list), which must be ready: to conversation (from channel_state), or to the only one linked when conversation is left out. Only linked people can be reached.',
	},
];
