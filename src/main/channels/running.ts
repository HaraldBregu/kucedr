import type { ChannelCommand } from '../../shared/channel';

export interface RunningChannel {
	state: 'starting' | 'ready' | 'error';
	version?: string;
	account?: string;
	invite?: string;
	// Where it can post without anyone writing there first.
	places?: { id: string; name: string; group?: string }[];
	error?: string;
	// Longest text the chat app takes in one message.
	limit: number;
	post?: (command: ChannelCommand) => void;
	kill?: () => void;
	retry?: ReturnType<typeof setTimeout>;
	attempt: number;
}

/** The channels that are switched on, by plugin id. */
export const running = new Map<string, RunningChannel>();
