import type { WebContents } from 'electron';
import type { IDisposable, IPty } from 'node-pty';

export interface TerminalSession {
	readonly id: string;
	readonly shell: string;
	readonly args: string[];
	readonly cwd: string;
	cols: number;
	rows: number;
	readonly process: IPty;
	readonly createdAt: number;
	exited: boolean;
	// The windows that show it; none for a bot chat's program started by main or left by every window.
	readonly viewers: Set<WebContents>;
	// The bot chat it runs, which is its id too; it keeps running when its windows go.
	readonly session?: string;
	// A bot chat's output so far, replayed to a window that opens it later.
	buffer?: string;
	readonly dataSubscription: IDisposable;
	exitSubscription?: IDisposable;
	// Ends what a bot's terminal chat set up for its program; see bot.ts.
	readonly dispose?: () => void;
}
