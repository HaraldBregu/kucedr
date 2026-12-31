export const BOARD_TEXT_MAX = 2000;
export const BOARD_BOTS_MAX = 10;

// What one bot mentioned in a note did with it. read: it has the note and is deciding whether there is something in it for it to do,
// which happens only once.
export interface BoardRead {
	readonly state: 'read' | 'skipped' | 'working' | 'done' | 'failed';
	readonly at: string;
	readonly why?: string;
	// The chat it works on the note in.
	readonly session?: string;
	// The start of its last reply there.
	readonly report?: string;
}

// A note on a workspace's white board, which the bots, in their chats and tasks, and the main agent all write on and read. It is not a
// message to anyone: the bots it mentions with @ are shown it and each decides whether to act on it.
export interface BoardNote {
	readonly id: string;
	readonly workspace: string;
	// "main" or the id of the bot that wrote it.
	readonly from: string;
	readonly text: string;
	readonly at: string;
	// The ids of the bots it mentions.
	readonly bots: readonly string[];
	// The bots whose work led to the note, the writer last; a mention starts none of them again.
	readonly chain: readonly string[];
	readonly reads: Readonly<Record<string, BoardRead>>;
}
