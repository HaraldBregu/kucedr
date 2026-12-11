import type { AgentSessionSummary, ModelReasoningEffort } from './agent_types';
import type { MemoryEntry } from './memory_types';

// The Kucedr mark drawn over a gradient with a shadow; a recipe, not an image.
export interface BotAvatar {
	readonly from: string;
	readonly to: string;
	readonly angle: number;
	readonly shadow: 'none' | 'soft' | 'hard' | 'glow';
	// The picture shown for the bot: a file name in resources/bots without the extension.
	readonly image?: string;
	// A generated picture, shown instead: the absolute path of a file in the library.
	readonly file?: string;
}

// What a bot is doing while its turn loop runs.
export interface BotStatus {
	readonly session: string;
	// task: handed by the main agent or another bot; chat: answering the user.
	readonly kind: 'task' | 'chat';
	readonly task: string;
	readonly since: string;
}

// One run a bot made on its own goal.
export interface BotRun {
	readonly at: string;
	readonly session: string;
	readonly trigger: 'schedule' | 'manual';
	readonly durationMs: number;
	readonly error?: string;
}

export interface Bot {
	readonly id: string;
	readonly name: string;
	readonly prompt: string;
	// Set by the app while the bot works, gone when it is free.
	readonly status?: BotStatus;
	// What the bot works on by itself, from its schedule or "Run now".
	readonly goal?: string;
	// Five-field cron; without it the goal runs only on demand.
	readonly schedule?: string;
	// Its own runs, newest first, at most 20; written by the app.
	readonly runs?: readonly BotRun[];
	readonly avatar: BotAvatar;
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly effort?: ModelReasoningEffort;
	// Skills the bot may load, by name; bots made before skills could be picked have every skill.
	readonly skills?: readonly string[];
	// Tools switched off for this bot; every other tool is on.
	readonly toolsOff: readonly string[];
	// Tools that ask the user first; with nobody to ask, in a handed or scheduled task, they are refused. Every other tool runs without asking.
	readonly toolsAsk?: readonly string[];
	// Other users' bots may hand this bot tasks, and it may hand tasks to the bots in the online registry.
	readonly online?: boolean;
	// The workspace the bot belongs to; bots made before workspaces had none and belong to the default one.
	readonly workspace?: string;
	readonly createdAt: string;
}

export type BotInput = Omit<Bot, 'id' | 'createdAt' | 'workspace' | 'status' | 'runs'>;

export interface BotsApi {
	list(): Promise<Bot[]>;
	create(input: BotInput): Promise<Bot>;
	update(id: string, input: BotInput): Promise<Bot>;
	remove(id: string): Promise<void>;
	// Marks a chat that has not started yet as belonging to the bot.
	start(id: string, sessionId: string): Promise<void>;
	sessions(id: string): Promise<AgentSessionSummary[]>;
	// Starts the bot on its goal now.
	run(id: string): Promise<void>;
	// The facts in the bot's own memory, retired ones included.
	memory(id: string): Promise<MemoryEntry[]>;
	updateMemory(id: string, fact: string, text: string): Promise<void>;
	forgetMemory(id: string, fact: string): Promise<void>;
}
