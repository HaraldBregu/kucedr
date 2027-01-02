export const terminalPrograms = ['claude', 'codex', 'pi', 'cline', 'opencode'] as const;
export type TerminalProgram = (typeof terminalPrograms)[number];

export const chatPrograms = [...terminalPrograms, 'shell'] as const;
export type ChatProgram = (typeof chatPrograms)[number];

// Programs that load the notes folder's MEMORY.md themselves, so a bot's prompt need not carry it.
export const READS_OWN_MEMORY: ReadonlySet<TerminalProgram> = new Set(['claude']);

// Kept after a part of a terminal's output once its size changes: the size that part was printed at, which a replay draws it at
// again. It reads as a request for that size, which xterm does not heed.
export const printedAt = (cols: number, rows: number): string => `\x1b[8;${rows};${cols}t`;

export interface TerminalCreateRequest {
	// For a bot chat, the chat's id: its program is known by it in every window.
	readonly id: string;
	readonly cwd?: string;
	// A coding agent's own program to run in place of the shell.
	readonly program?: TerminalProgram;
	// The bot chat the program answers in, so it starts as that bot and its turns count as the bot's work.
	// Its program keeps running when windows close, unless nothing was typed in it and no work handed to it goes on; a create while
	// it runs only shows it in this window too.
	// Without a program, the shell keeps running in any case, through reloads and quits, and a create shows it again.
	readonly session?: string;
	// The shell to run in place of the user's own, by its name in shells().
	readonly shell?: string;
	readonly cols: number;
	readonly rows: number;
}

export interface TerminalSessionInfo {
	readonly id: string;
	readonly shell: string;
	readonly cwd: string;
	readonly cols: number;
	readonly rows: number;
	readonly createdAt: number;
	// This computer's name, which a shell gives with its folder; one of another computer comes over a remote connection.
	readonly host: string;
	// What a bot chat's program, already running, has printed so far, to draw before its next output.
	readonly replay?: string;
	// Whether a screen reader reads the app.
	readonly reader?: boolean;
}

export interface TerminalWriteRequest {
	readonly id: string;
	readonly data: string;
}

export interface TerminalResizeRequest {
	readonly id: string;
	readonly cols: number;
	readonly rows: number;
}

export interface TerminalKillRequest {
	readonly id: string;
}

export interface TerminalLocateRequest {
	readonly cwd: string;
	readonly paths: readonly string[];
}

// A file or folder that is there, by its absolute path.
export interface TerminalPlace {
	readonly path: string;
	readonly folder: boolean;
}

export interface TerminalDataEvent {
	readonly id: string;
	readonly data: string;
}

export interface TerminalExitEvent {
	readonly id: string;
	readonly exitCode: number;
	readonly signal?: number;
}

export interface TerminalApi {
	create(request: TerminalCreateRequest): Promise<TerminalSessionInfo>;
	write(request: TerminalWriteRequest): void;
	resize(request: TerminalResizeRequest): void;
	// Ends the program, a bot chat's too.
	kill(request: TerminalKillRequest): Promise<boolean>;
	// This window stops showing a bot chat's program; a create shows it again with its replay, or resumed when it has ended since.
	detach(request: TerminalKillRequest): void;
	// The coding agents' programs installed on this computer.
	programs(): Promise<TerminalProgram[]>;
	// The names of the shells installed on this computer, the user's own first.
	shells(): Promise<string[]>;
	// Each of the paths, taken from cwd, that exists, and null for the others.
	locate(request: TerminalLocateRequest): Promise<(TerminalPlace | null)[]>;
	// Shows a file or folder in the file manager.
	reveal(path: string): Promise<void>;
	// Whether a terminal of this window has the focus, whose keys then come before the app's own shortcuts.
	focus(focused: boolean): void;
	onData(callback: (event: TerminalDataEvent) => void): () => void;
	onExit(callback: (event: TerminalExitEvent) => void): () => void;
}
