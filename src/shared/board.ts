export const BOARD_TEXT_MAX = 2000;
export const BOARD_BOTS_MAX = 10;

// What one bot named on a note did with it. read: it has the note and is deciding whether it is work for it, which happens only once.
export interface BoardRead {
	readonly state: 'read' | 'skipped' | 'working' | 'done' | 'failed';
	readonly at: string;
	readonly why?: string;
	// The chat it works on the note in.
	readonly session?: string;
	// The start of its last reply there.
	readonly report?: string;
}

// A note on a workspace's board: work one bot, or the main agent, leaves for the bots it names, who each decide whether to take it.
export interface BoardNote {
	readonly id: string;
	readonly workspace: string;
	// "main" or the id of the bot that posted it.
	readonly from: string;
	readonly text: string;
	readonly at: string;
	// The ids of the bots it is for.
	readonly bots: readonly string[];
	// The bots whose work led to the note, the poster last; none of them can be named on it.
	readonly chain: readonly string[];
	readonly reads: Readonly<Record<string, BoardRead>>;
}
