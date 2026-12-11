import type { AgentSessionSummary, ModelReasoningEffort } from './agent_types';

// The Kucedr mark drawn over a gradient with a shadow; a recipe, not an image.
export interface BotAvatar {
	readonly from: string;
	readonly to: string;
	readonly angle: number;
	readonly shadow: 'none' | 'soft' | 'hard' | 'glow';
}

// What a bot is doing while its turn loop runs.
export interface BotStatus {
	readonly session: string;
	// task: handed by the main agent or another bot; chat: answering the user.
	readonly kind: 'task' | 'chat';
	readonly task: string;
	readonly since: string;
}

export interface Bot {
	readonly id: string;
	readonly name: string;
	readonly prompt: string;
	// Set by the app while the bot works, gone when it is free.
	readonly status?: BotStatus;
	readonly avatar: BotAvatar;
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly effort?: ModelReasoningEffort;
	// Skills the bot may load, by name; bots made before skills could be picked have every skill.
	readonly skills?: readonly string[];
	// Tools switched off for this bot; every other tool is on.
	readonly toolsOff: readonly string[];
	// Accepted contacts' bots may hand this bot tasks, and it may hand tasks to theirs.
	readonly online?: boolean;
	// The workspace the bot belongs to; bots made before workspaces had none and belong to the default one.
	readonly workspace?: string;
	readonly createdAt: string;
}

export type BotInput = Omit<Bot, 'id' | 'createdAt' | 'workspace' | 'status'>;

export interface BotsApi {
	list(): Promise<Bot[]>;
	create(input: BotInput): Promise<Bot>;
	update(id: string, input: BotInput): Promise<Bot>;
	remove(id: string): Promise<void>;
	// Marks a chat that has not started yet as belonging to the bot.
	start(id: string, sessionId: string): Promise<void>;
	sessions(id: string): Promise<AgentSessionSummary[]>;
}
