export interface TaskEnded {
	durationMs: number;
	chain?: string[];
	originChatId?: string;
	workspaceId?: string;
	name?: string;
	error?: string;
	report?: string;
}

export interface BotStarted {
	bot: string;
	task: string;
	workspaceId: string;
	chain: string[];
}

export interface BotEnded {
	bot: string;
	// The bot's name and its chat; events logged before these were added have neither.
	name?: string;
	session?: string;
	// The background task that ended; none when the bot ended a task handed to it or a turn in a chat with the user.
	task?: string;
	// That task's first line.
	taskName?: string;
	workspaceId: string;
	// The bots whose runs led to this one and the background tasks among those runs, this bot and its task last.
	chain: string[];
	durationMs: number;
	error?: string;
	report?: string;
	incomplete?: true;
}

// A bot told the user something they need to know.
export interface BotNotified {
	bot: string;
	name: string;
	workspaceId: string;
	session: string;
	message: string;
}

// A command a coding agent ran in a bot's terminal ended.
export interface BotCommand {
	bot: string;
	workspaceId: string;
	// The bots whose runs led to it, this bot last.
	chain: string[];
	session: string;
	command: string;
	exitCode?: number;
	// The end of what it printed.
	output?: string;
}

export interface WorkEventPayloads {
	'task.started': { workspaceId: string; originChatId?: string; chain?: string[] };
	'task.progress': { step: number; skipped?: number };
	'task.finished': TaskEnded;
	'task.failed': TaskEnded;
	'task.stopped': TaskEnded;
	'bot.started': BotStarted;
	'bot.finished': BotEnded;
	'bot.failed': BotEnded;
	'bot.command': BotCommand;
	'bot.notified': BotNotified;
	'script.started': { workspaceId: string; chatId: string };
	'script.output': { bytes: number; lines: number };
	'script.exited': { durationMs: number; exitCode?: number; signal?: string };
	'agent.state': { state: 'thinking' | 'waiting' | 'blocked' };
	'tool.called': { tool: string; skipped?: number };
	'tool.denied': { tool: string; skipped?: number };
}

export type WorkEventType = keyof WorkEventPayloads;

export type WorkEvent = {
	[T in WorkEventType]: {
		readonly id: string;
		readonly type: T;
		readonly ts: string;
		readonly source: string;
		readonly subject?: string;
		readonly schema: 1;
		readonly payload: WorkEventPayloads[T];
	};
}[WorkEventType];

export interface BoardEntry {
	readonly kind: 'script' | 'task' | 'bot';
	readonly id: string;
	readonly state: 'running' | 'done' | 'failed';
	readonly startedAt: string;
	readonly endedAt?: string;
	readonly workspaceId: string;
	readonly chatId?: string;
	readonly exitCode?: number;
	readonly signal?: string;
	// A bot's outcome: its name, its task's first line, one line of what it said, and whether it called notify.
	readonly name?: string;
	readonly task?: string;
	readonly text?: string;
	readonly notice?: boolean;
	readonly detail?: string;
	readonly durationMs?: number;
}
