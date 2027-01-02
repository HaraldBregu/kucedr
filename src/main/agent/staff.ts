import type { Tool } from './types';

// The bots as the main agent has them: it manages them and hands them work with one tool, and knows nothing of how they run.
export interface Staff {
	// The tool for a run in one of its chats. user: the user's own message started the run, and written is when that came.
	tool(session: string, user: boolean, written: number): Tool;
	// The workspace board, where it leaves work for the bots named on a note and reads what they did with it.
	board(): Tool[];
	// The bots that exist, by id: a chat of any other is the main agent's.
	ids(): ReadonlySet<string>;
	// The workspace's bots, for the run context. cards: the chat can show bots as cards.
	note(cards?: boolean): string;
	// What a bot waits on from a chat of the main agent.
	asked(session: string): string | undefined;
	// The conversations of the chats that match go on in another chat: what the bots still do for them is told there. workspace: the
	// one the bot works in.
	moved(matches: (session: string, workspace: string) => boolean, to: string): void;
	lead(session: string, chain: readonly string[]): void;
}
