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
		editor: 'Shows one channel: its state, the people linked to it and where it can post.',
		description:
			'Returns channel (an id from channel_list) whole: whether it is switched on, its state and error, the people linked to it with the conversation that reaches each, marked shared when others read it too because that person has not written directly yet, and under places where it can post without anyone writing there first, such as Discord server channels, each with its conversation, name and server.',
	},
	{
		id: 'channel_send',
		of: 'channels',
		fixed: { action: 'send' },
		fields: ['channel', 'conversation', 'text'],
		required: ['channel', 'text'],
		label: 'Send to channel',
		editor: 'Sends a message to a person linked to a channel, or posts it in one of its places.',
		description:
			"Sends text to channel (an id from channel_list), which must be ready: to conversation (from channel_state), a linked person's or a place's, or to the only one linked, directly, when conversation is left out. Everyone in a place or a shared conversation reads what is sent there.",
	},
];
