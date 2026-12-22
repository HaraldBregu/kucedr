import type { WebContents } from 'electron';
import type { IDisposable } from 'node-pty';
import type { Pty } from './pty';

export interface TerminalSession {
	readonly id: string;
	readonly shell: string;
	readonly args: string[];
	readonly cwd: string;
	cols: number;
	rows: number;
	readonly process: Pty;
	// It runs in the agents daemon, which keeps it going when the app quits.
	readonly held?: boolean;
	readonly createdAt: number;
	exited: boolean;
	// The windows that show it; none for a bot chat's program started by main or left by every window.
	readonly viewers: Set<WebContents>;
	// The bot chat it runs, which is its id too; it keeps running when its windows go, unless it was opened only to read.
	readonly session?: string;
	// A bot chat's output so far, replayed to a window that opens it later.
	buffer?: string;
	// A bot chat's DEC private modes set by output trimmed from its buffer, each at its last state (h or l) and in the order of
	// its last change, set again before the replay since the buffer has lost the sequences that set them.
	readonly modes?: Map<string, string>;
	// The exit of a program main is closing; a create for its chat waits for it and starts the program anew.
	closing?: Promise<void>;
	dataSubscription: IDisposable;
	exitSubscription?: IDisposable;
	// Whether work handed to a bot chat goes on in its program; see bot.ts.
	readonly open?: () => boolean;
	// The user typed something in it.
	typed?: boolean;
	// Ends what a bot's terminal chat set up for its program, with its exit code when it exited by itself; see bot.ts.
	readonly dispose?: (code?: number) => void;
}
