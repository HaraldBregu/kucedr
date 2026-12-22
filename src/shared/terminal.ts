export const terminalPrograms = ['claude', 'codex', 'pi', 'cline', 'opencode'] as const;
export type TerminalProgram = (typeof terminalPrograms)[number];

// Programs that load the notes folder's MEMORY.md themselves, so a bot's prompt need not carry it.
export const READS_OWN_MEMORY: ReadonlySet<TerminalProgram> = new Set(['claude']);
// Programs that tell no turn's end: their exit, once started and without an error, ends the work.
export const ENDS_ON_EXIT: ReadonlySet<TerminalProgram> = new Set(['cline']);

export interface TerminalCreateRequest {
	// For a bot chat, the chat's id: its program is known by it in every window.
	readonly id: string;
	readonly cwd?: string;
	// A coding agent's own program to run in place of the shell.
	readonly program?: TerminalProgram;
	// The bot chat the program answers in, so it starts as that bot and its turns count as the bot's work.
	// Its program keeps running when windows close, unless nothing was typed in it and no work handed to it goes on; a create while
	// it runs only shows it in this window too.
	// Without a program, the shell keeps running the same way, through reloads and quits, and a create shows it again.
	readonly session?: string;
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
	// What a bot chat's program, already running, has printed so far, to draw before its next output.
	readonly replay?: string;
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
	onData(callback: (event: TerminalDataEvent) => void): () => void;
	onExit(callback: (event: TerminalExitEvent) => void): () => void;
}
