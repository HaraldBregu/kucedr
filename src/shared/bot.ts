import type { AgentSessionSummary, ModelReasoningEffort } from './agent_types';
import type { BoardNote } from './board';
import type { CodingThinkingLevel } from './coding_types';
import type { MemoryEntry } from './memory_types';
import type { ChatProgram } from './terminal';

export const BOT_NAME_MAX = 60;
export const BOT_DETAIL_MAX = 60;
export const BOT_DESCRIPTION_MAX = 20_000;
export const BOT_PICTURE_MAX = 1000;
export const BOT_IMAGE = /^[a-z][a-z0-9-]{0,39}$/;
export const BOT_PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i;
export const BOT_TASK_MAX = 4000;
export const BOT_FOLDER_MAX = 500;
export const BOT_COMMAND_MAX = 200;
export const BOT_URL_MAX = 2048;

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
	// How many turn loops the bot runs at once; set by the app.
	readonly count?: number;
}

// What starts one of a bot's background tasks; a new kind needs a listener in main/bots/listeners.
export type BotTrigger =
	// Five-field cron. since: when it was set, written by the app; one saved before that was kept has none.
	| { readonly kind: 'schedule'; readonly cron: string; readonly since?: string }
	// A folder inside the one the bot works in, relative to it; empty is that folder itself.
	| { readonly kind: 'files'; readonly folder: string }
	| { readonly kind: 'start' }
	// A request to the app's address on this computer.
	| { readonly kind: 'webhook' }
	// A web address read every so many minutes: the task starts when the text of what it gives changed since the last look.
	| { readonly kind: 'page'; readonly url: string; readonly minutes: number }
	// Another bot of the workspace ended a piece of work: one of its own tasks, a task handed to it or a turn in a chat with the user.
	// bot: its id, any bot when left out; outcome: only then, either when left out. With command it starts instead each time a command
	// ends that a coding agent ran in a bot's terminal; command: only one that holds this text.
	| { readonly kind: 'event'; readonly bot?: string; readonly outcome?: 'done' | 'failed' | 'command'; readonly command?: string }
	| { readonly kind: 'task'; readonly task: string; readonly on: 'start' | 'end' }
	// Something the computer reports; unlock and battery are not reported on Linux.
	| { readonly kind: 'device'; readonly on: 'wake' | 'unlock' | 'online' | 'battery' };

// How many triggers one background task can have.
export const BOT_TRIGGERS_MAX = 10;

// Work a bot does by itself in the background, in a chat of its own.
export interface BotTask {
	readonly id: string;
	// What to do, written in full because nobody is there to explain it.
	readonly text: string;
	// Without it the task runs only when the user or the main agent starts it.
	readonly trigger?: BotTrigger;
	// Further triggers beside trigger, never without it: any one of them starts the task. Read them all with taskTriggers.
	readonly also?: readonly BotTrigger[];
	// The coding agent the task runs on, in place of the bot's model. Its model, effort and permissions, left out, are the agent's own
	// in Settings > Coding.
	readonly harness?: { readonly id: string; readonly modelId?: string; readonly effort?: CodingThinkingLevel; readonly toolMode?: 'coding' | 'auto' };
	// The model the task runs on, in place of the bot's, with its effort; left out, the model's own effort, or the bot's when it is
	// the bot's model. Never together with harness.
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly effort?: ModelReasoningEffort;
	// The secret of a webhook trigger, sealed with the OS keystore; set by the app.
	readonly hook?: string;
	// The user paused it: it does not start by itself until they resume it, but it still runs when started by hand; set by the app.
	readonly paused?: true;
	// Switched off: it starts neither by itself nor by hand until switched on again, and a run at work was stopped when it was set.
	readonly disabled?: boolean;
}

// One run a bot made: of one of its background tasks, a task handed to it or a turn in a chat.
export interface BotRun {
	readonly at: string;
	readonly session: string;
	// The background task's id; other runs, and runs kept from before bots had several tasks, have none.
	readonly task?: string;
	// board: a note on the workspace board named the bot and it took the note.
	readonly trigger: 'manual' | 'board' | BotTrigger['kind'];
	readonly durationMs: number;
	readonly error?: string;
}

export interface Bot {
	readonly id: string;
	readonly name: string;
	// Its specialization in a word or two, such as Developer, Researcher or Social media.
	readonly detail?: string;
	// What it does: its role, how it works and what it hands back. Its chats start from it, and other bots read its start to decide what to ask it.
	readonly description: string;
	// Set by the app while the bot works, gone when it is free.
	readonly status?: BotStatus;
	// Switched off: none of its tasks start, nobody can write to it or hand it work, and what it worked on was stopped when it was set.
	readonly disabled?: boolean;
	// What the bot works on by itself in the background.
	readonly tasks?: readonly BotTask[];
	// Its own runs, newest first, at most 20; written by the app.
	readonly runs?: readonly BotRun[];
	readonly avatar: BotAvatar;
	// The model the bot answers through when nothing else was picked for a chat; left out, the app's. A bot has no type: what
	// answers is kept by each chat. A chat can run on a coding agent from Settings > Coding in place of the model, picked when it
	// starts (ChatHarness in the chat's own model), or be a terminal that runs a coding agent's own program as the bot.
	readonly model?: { readonly providerId: string; readonly modelId: string };
	readonly effort?: ModelReasoningEffort;
	// A voice-to-voice model that talks with the user in place of a chat model, so model and effort do not apply.
	readonly voice?: { readonly providerId: string; readonly modelId: string };
	// The speech-to-text model that writes down what the user dictates in the bot's chats; left out, it is the one in Settings.
	readonly transcription?: { readonly providerId: string; readonly modelId: string };
	// Skills the bot may load, by name; bots made before skills could be picked have every skill.
	readonly skills?: readonly string[];
	// Every tool this bot has, one id per function (BOT_TOOL_IDS); read it with botTools.
	readonly tools?: readonly string[];
	// Only on a bot saved before tools listed them all: the ones switched off. Saving the bot drops it.
	readonly toolsOff?: readonly string[];
	// MCP tools the bot may use, each as mcp__<server id>__<tool name>; none when left out.
	readonly mcp?: readonly string[];
	// Tools that ask the user first in a chat with them. In the bot's own background work nobody is there to ask and they run; in a task from another user they are refused.
	readonly toolsAsk?: readonly string[];
	// Other users' bots may hand this bot tasks, and it may hand tasks to the bots in the online registry.
	readonly online?: boolean;
	// The workspace the bot belongs to; bots made before workspaces had none and belong to the default one.
	readonly workspace?: string;
	// The absolute path of the folder the bot works in, in place of the workspace files; left out, it works in the workspace files.
	readonly folder?: string;
	readonly createdAt: string;
}

// A task that is new has no id yet; saving gives it one.
export type BotTaskInput = Omit<BotTask, 'id'> & { readonly id?: string };

export type BotInput = Omit<Bot, 'id' | 'createdAt' | 'workspace' | 'status' | 'runs' | 'tasks'> & { readonly tasks?: readonly BotTaskInput[] };

export type BotPauseTarget = { readonly session: string } | { readonly task: string };

export interface BotChange {
	readonly fields: readonly Exclude<keyof BotInput, 'tasks'>[];
	readonly tasks?: readonly string[];
}

// A bot with the chats the user has with it, latest first. needs: what the first of all its chats that waits for the user waits
// for, its background ones too.
export interface BotChats {
	readonly bot: Bot;
	readonly chats: readonly AgentSessionSummary[];
	readonly needs?: string;
}

export interface BotsApi {
	list(): Promise<Bot[]>;
	// The bots of every workspace, for the bots window.
	all(): Promise<BotChats[]>;
	create(input: BotInput, workspace?: string): Promise<Bot>;
	update(id: string, input: BotInput, change?: BotChange): Promise<Bot>;
	remove(id: string): Promise<void>;
	// To another workspace: a move takes the bot's chats and memory along, a copy only its setup.
	move(id: string, workspace: string): Promise<void>;
	copy(id: string, workspace: string): Promise<void>;
	// Marks a chat that has not started yet as belonging to the bot; with program, a terminal chat run by that coding agent's
	// program or the user's own shell, listed at once.
	start(id: string, sessionId: string, program?: ChatProgram): Promise<void>;
	sessions(id?: string): Promise<AgentSessionSummary[]>;
	// Starts one of the bot's background tasks now.
	run(id: string, task: string): Promise<void>;
	// Pauses one of the bot's background tasks or its terminal in a chat, or lets it go on.
	pause(id: string, paused: boolean, target: BotPauseTarget): Promise<void>;
	// Where a saved webhook task takes its requests on this computer, with its secret.
	hook(id: string, task: string): Promise<{ port: number; token: string }>;
	// Lets the user pick a folder for a files trigger inside root, the bot's own folder, or the workspace files without one; the answer is relative to it, and nothing when they cancel.
	folder(root?: string): Promise<string | undefined>;
	// Lets the user pick the folder a bot works in, anywhere; its absolute path, and nothing when they cancel.
	directory(root?: string): Promise<string | undefined>;
	// Shows the bot's memory file in its folder.
	openMemory(id: string): Promise<void>;
	// What the bot remembers, and taking one item out of it by its id.
	memories(id: string): Promise<MemoryEntry[]>;
	forget(id: string, match: string): Promise<void>;
	// The notes on the workspace board, newest first, and taking one off it.
	board(): Promise<BoardNote[]>;
	unpost(id: string): Promise<void>;
}
