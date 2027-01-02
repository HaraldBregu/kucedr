export type CoderHarness = string;
export type CodingProviderId = string;

export const CODING_THINKING_LEVELS = [
	'off',
	'minimal',
	'low',
	'medium',
	'high',
	'xhigh',
	'max',
] as const;
export const CODING_TOOL_MODES = ['read-only', 'coding', 'auto'] as const;

export type CodingThinkingLevel = (typeof CODING_THINKING_LEVELS)[number];
export type CodingToolMode = (typeof CODING_TOOL_MODES)[number];
export type CodingRunMode = 'agent';

export interface CodingSettings {
	readonly runtime: CoderHarness;
	readonly workingDirectory?: string;
	readonly providerId: string;
	readonly modelId: string;
	readonly thinkingLevel: CodingThinkingLevel;
	readonly toolMode: CodingToolMode;
}

export interface CodingModel {
	readonly thinkingLevels?: readonly CodingThinkingLevel[];
	readonly id: string;
	readonly name: string;
	readonly reasoning: boolean;
	readonly contextWindow: number;
	/** Has a faster, pricier way to answer. */
	readonly fast?: boolean;
	/** Can split its work over many agents of its own: Claude's ultracode, Codex's ultra effort. */
	readonly ultra?: boolean;
}

/** A coding agent's choices beside its model and effort, each taken by the agents that have it. */
export interface CodingModes {
	/** Plans first and changes nothing. */
	readonly plan?: boolean;
	readonly fast?: boolean;
	readonly ultra?: boolean;
	/** Works in a detached git worktree of the folder of its own, kept for the session. */
	readonly worktree?: boolean;
	/** How many mistakes in a row it makes before it gives up. */
	readonly retries?: number;
}

/** A coding agent that answers in a chat in place of a model, by its id, with the model and effort it runs at and whether it asks before it changes files and runs commands (coding) or not (auto); left out, they are the agent's own in Settings > Coding. */
export type ChatHarness = { readonly id: string; readonly modelId?: string; readonly effort?: CodingThinkingLevel; readonly toolMode?: 'coding' | 'auto' } & CodingModes;

/** What answers in a chat: a model, or with harness a coding agent in its place. The model stays for what only a model does there, such as the chat's title; its ids are empty when the chat started on a coding agent with no model set up. */
export interface ChatModel {
	readonly providerId: string;
	readonly modelId: string;
	readonly harness?: ChatHarness;
}

export interface CodingHarnessInfo {
	readonly id: string;
	readonly name: string;
	/** The agent's folder under its plugin's agents/, such as coding. */
	readonly type?: string;
	readonly description?: string;
	readonly provider: { readonly id: string; readonly name: string };
	readonly setup?: 'model' | 'key';
	/** Where to create the API key a `key` agent signs in with. */
	readonly apiKeyUrl?: string;
	/** The providers in Settings > Providers whose saved key fits this agent. */
	readonly providers?: readonly string[];
	/** The plugin's icons as data URLs. */
	readonly icon?: string;
	readonly iconDark?: string;
	/** The installed version of the program this agent runs, when it is known. */
	readonly version?: string;
	/** What it has of a plan mode and of a goal it keeps working toward, set with /goal. */
	readonly features?: readonly ('plan' | 'goal' | 'worktree' | 'retries' | 'pdf')[];
	/** What the agent calls its ultra mode, when it has a name of its own. */
	readonly ultraName?: string;
}

export interface CodingProvider {
	readonly id: string;
	readonly name: string;
	readonly authentication: 'oauth' | 'api-key';
	readonly configured: boolean;
	readonly authType?: 'oauth' | 'api_key';
	readonly authSource?: string;
	readonly managed?: boolean;
	/** Providers an agent with its own accounts is signed in to, each signed out on its own. */
	readonly accounts?: readonly CodingAccount[];
	readonly models: readonly CodingModel[];
}

export interface CodingAccount {
	readonly id: string;
	readonly name: string;
}

/** A command of a coding agent's own, sent as a message that starts with a slash and its name. */
export interface CodingCommand {
	readonly name: string;
	readonly description: string;
	/** What may follow the name, as the agent words it. */
	readonly hint?: string;
}

export interface CodingCatalog {
	readonly providers: readonly CodingProvider[];
}

export interface CodingProject {
	readonly id: string;
	readonly name: string;
	readonly directory: string;
	readonly kind: 'agent-workspace' | 'external';
	readonly createdAt: string;
	readonly lastOpenedAt: string;
	readonly available: boolean;
	readonly settings?: CodingSettings;
}

export interface CodingSessionSummary {
	readonly runtime?: CoderHarness;
	readonly workingDirectory?: string;
	readonly settings?: CodingSettings;
	readonly id: string;
	readonly projectId: string;
	readonly title: string;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly messageCount: number;
}

export type CodingSessionBlock =
	| {
			readonly id: string;
			readonly type: 'tool';
			readonly toolName: string;
			readonly status: 'running' | 'succeeded' | 'failed';
			readonly timestamp: string;
	  }
	| {
			readonly id: string;
			readonly type: 'interaction';
			readonly toolName: string;
			readonly input: unknown;
			readonly status: 'approved' | 'denied' | 'cancelled';
			readonly timestamp: string;
	  }
	| {
			readonly id: string;
			readonly type: 'message';
			readonly role: 'user' | 'assistant';
			readonly content: string;
			readonly timestamp: string;
	  }
	| {
			readonly id: string;
			readonly type: 'command';
			readonly command: string;
			readonly output: string;
			readonly status: 'succeeded' | 'failed' | 'cancelled';
			readonly exitCode?: number;
			readonly truncated: boolean;
			readonly timestamp: string;
	  };

export interface CodingSessionSnapshot {
	readonly session: CodingSessionSummary;
	readonly blocks: readonly CodingSessionBlock[];
}

export interface CodingRunRequest {
	readonly settings?: CodingSettings;
	readonly workingDirectory?: string;
	readonly projectId: string;
	readonly sessionId?: string;
	readonly mode: CodingRunMode;
	readonly input: string;
	/** Images and PDFs sent with the input. */
	readonly files?: readonly CodingFile[];
	/** Added to the agent's own system prompt for this turn: who it is and what the session is. */
	readonly system?: string;
	/** A bot's current choices; each replaces the existing session's own. */
	readonly toolMode?: 'coding' | 'auto';
	readonly modelId?: string;
	readonly thinkingLevel?: CodingThinkingLevel;
	readonly modes?: CodingModes;
}

// An image or a PDF attached to a coding agent's prompt.
export interface CodingFile {
	readonly name: string;
	readonly mimeType: string;
	readonly base64: string;
}

export interface CodingRunResult {
	readonly projectId: string;
	readonly sessionId: string;
	readonly output: string;
}

interface CodingResponseEventBase {
	readonly runId: string;
	readonly projectId: string;
	readonly sessionId: string;
}

/** A session's tokens so far, as its coding agent counts them. The agent's provider bills them, not Kucedr. */
export interface CodingUsage {
	/** Every input token, those read from the cache included. */
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cachedTokens?: number;
	/** US dollars by the agent's own estimate; absent when it gives none. */
	readonly cost?: number;
}

export interface CoderInteraction {
	readonly toolName: string;
	readonly input: unknown;
	readonly kind?: 'approval' | 'input';
	readonly questions?: readonly {
		readonly id: string;
		readonly question: string;
		readonly options?: readonly string[];
		readonly secret?: boolean;
		/** For an API key: the provider whose key in Settings > Providers fits it best. */
		readonly provider?: string;
	}[];
}

export interface CoderInteractionResponse {
	readonly approved: boolean;
	readonly answers?: Record<string, string>;
}

export type CodingResponseEvent =
	| (CodingResponseEventBase &
			CoderInteraction & { readonly type: 'interaction'; readonly requestId: string })
	| (CodingResponseEventBase & {
			readonly type: 'interaction-resolved';
			readonly requestId: string;
			readonly approved: boolean;
	  })
	| (CodingResponseEventBase & {
			readonly type: 'status';
			readonly status: 'started' | 'completed' | 'cancelled';
	  })
	| (CodingResponseEventBase & { readonly type: 'text-delta'; readonly delta: string })
	| (CodingResponseEventBase & { readonly type: 'thinking-delta'; readonly delta: string })
	| (CodingResponseEventBase & {
			readonly type: 'tool-start';
			readonly toolCallId: string;
			readonly toolName: string;
	  })
	| (CodingResponseEventBase & {
			readonly type: 'tool-end';
			readonly toolCallId: string;
			readonly toolName: string;
			readonly isError: boolean;
			readonly paths?: readonly string[];
	  })
	| (CodingResponseEventBase & {
			readonly type: 'command-start';
			readonly commandId?: string;
			readonly command: string;
	  })
	| (CodingResponseEventBase & {
			readonly type: 'command-output';
			readonly commandId?: string;
			readonly delta: string;
	  })
	| (CodingResponseEventBase & {
			readonly type: 'command-end';
			readonly commandId?: string;
			readonly exitCode?: number;
			readonly cancelled: boolean;
			readonly truncated: boolean;
	  })
	| (CodingResponseEventBase & CodingUsage & { readonly type: 'usage' })
	| (CodingResponseEventBase & { readonly type: 'error'; readonly message: string });

export type CodingAuthEvent =
	| { readonly type: 'progress'; readonly message: string }
	| { readonly type: 'info'; readonly message: string; readonly url?: string }
	| { readonly type: 'auth-url'; readonly url: string; readonly instructions?: string }
	| {
			readonly type: 'prompt';
			readonly message: string;
			readonly options?: readonly string[];
			readonly secret?: boolean;
			readonly provider?: string;
			/** Providers with a key saved in Settings > Providers, offered in place of typing one. */
			readonly saved?: readonly CodingAccount[];
	  }
	| {
			readonly type: 'device-code';
			readonly userCode: string;
			readonly verificationUri: string;
			readonly expiresInSeconds?: number;
	  };

export interface CodingAuthStatus {
	readonly configured: boolean;
	readonly type?: 'oauth' | 'api_key';
	readonly source?: string;
}

export function isCodingSettings(value: unknown): value is CodingSettings {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const settings = value as Partial<CodingSettings>;
	return (
		typeof settings.runtime === 'string' &&
		settings.runtime.length > 0 &&
		(settings.workingDirectory === undefined || typeof settings.workingDirectory === 'string') &&
		typeof settings.providerId === 'string' &&
		settings.providerId.length > 0 &&
		typeof settings.modelId === 'string' &&
		typeof settings.thinkingLevel === 'string' &&
		CODING_THINKING_LEVELS.includes(settings.thinkingLevel as CodingThinkingLevel) &&
		typeof settings.toolMode === 'string' &&
		CODING_TOOL_MODES.includes(settings.toolMode as CodingToolMode)
	);
}

export type CodingActivityStatus = 'running' | 'waiting' | 'queued' | 'idle' | 'cancelled' | 'failed';

export interface CodingActivitySession {
	readonly id: string;
	readonly chatId: string;
	readonly workspaceId: string;
	readonly harness: string;
	readonly model?: string;
	readonly folder: string;
	readonly task: string;
	readonly status: CodingActivityStatus;
	/** The session a queued one waits for. */
	readonly waitsFor?: string;
	readonly startedAt: string;
	readonly lastEventAt?: string;
	readonly review?: boolean;
	readonly bot?: boolean;
	readonly lastEvent?: string;
	readonly changedFiles: readonly string[];
	readonly usage?: CodingUsage;
	readonly error?: string;
}

export interface CodingActivityApproval {
	readonly requestId: string;
	readonly session: string;
	readonly harness: string;
	readonly folder: string;
	readonly toolName: string;
	readonly summary: string;
}

export interface CodingActivity {
	readonly sessions: readonly CodingActivitySession[];
	readonly approvals: readonly CodingActivityApproval[];
}
