import type { AgentSessionSummary, ModelReasoningEffort } from './agent_types';

// The Kucedr mark drawn over a gradient with a shadow; a recipe, not an image.
export interface BotAvatar {
	readonly from: string;
	readonly to: string;
	readonly angle: number;
	readonly shadow: 'none' | 'soft' | 'hard' | 'glow';
}

export interface Bot {
	readonly id: string;
	readonly name: string;
	readonly prompt: string;
	readonly avatar: BotAvatar;
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly effort?: ModelReasoningEffort;
	// Tools switched off for this bot; every other tool is on.
	readonly toolsOff: readonly string[];
	readonly createdAt: string;
}

export type BotInput = Omit<Bot, 'id' | 'createdAt'>;

export interface BotsApi {
	list(): Promise<Bot[]>;
	create(input: BotInput): Promise<Bot>;
	update(id: string, input: BotInput): Promise<Bot>;
	remove(id: string): Promise<void>;
	// Marks a chat that has not started yet as belonging to the bot.
	start(id: string, sessionId: string): Promise<void>;
	sessions(id: string): Promise<AgentSessionSummary[]>;
}
