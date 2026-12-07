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
export type CodingRunMode = 'agent' | 'shell';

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

export interface CodingCatalog {
	readonly providers: readonly CodingProvider[];
}

export interface CodingProjectCreate {
	readonly name: string;
	readonly settings?: CodingSettings;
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

export interface CodingProjectFile {
	readonly path: string;
	readonly type: 'file' | 'directory';
}

export type CodingProjectInstructionScope = 'workspace' | 'ancestor' | 'coding-global';

export interface CodingProjectInstructionSource {
	readonly path: string;
	readonly scope: CodingProjectInstructionScope;
}

export interface CodingProjectInstructions {
	readonly projectId: string;
	readonly activeFilePath: string;
	readonly activeFileName: string;
	readonly defaultFileName: string;
	readonly content: string;
	readonly exists: boolean;
	readonly editable: boolean;
	readonly revision: string;
	readonly loadedSources: readonly CodingProjectInstructionSource[];
}

export interface CodingProjectInstructionsUpdate {
	readonly content: string;
	readonly expectedRevision: string;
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

export function isCodingProjectCreate(value: unknown): value is CodingProjectCreate {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const input = value as Partial<CodingProjectCreate>;
	if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120)
		return false;
	if (input.settings === undefined) return true;
	return isCodingSettings(input.settings);
}

export function isCodingRunRequest(value: unknown): value is CodingRunRequest {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const request = value as Partial<CodingRunRequest>;
	return (
		typeof request.projectId === 'string' &&
		(request.projectId.trim().length > 0 ||
			(typeof request.workingDirectory === 'string' &&
				request.workingDirectory.trim().length > 0) ||
			(typeof request.settings?.workingDirectory === 'string' &&
				request.settings.workingDirectory.trim().length > 0)) &&
		(request.settings === undefined || isCodingSettings(request.settings)) &&
		(request.workingDirectory === undefined || typeof request.workingDirectory === 'string') &&
		(request.sessionId === undefined ||
			(typeof request.sessionId === 'string' && request.sessionId.trim().length > 0)) &&
		(request.mode === 'agent' || request.mode === 'shell') &&
		typeof request.input === 'string' &&
		request.input.trim().length > 0
	);
}

export function isCodingProjectInstructionsUpdate(
	value: unknown
): value is CodingProjectInstructionsUpdate {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const update = value as Partial<CodingProjectInstructionsUpdate>;
	return (
		typeof update.content === 'string' &&
		typeof update.expectedRevision === 'string' &&
		update.expectedRevision.length > 0
	);
}

export function isCodingProjectFilePath(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.trim().length > 0 &&
		!value.includes('\0') &&
		!value.startsWith('/') &&
		!value.startsWith('\\')
	);
}

export function isCodingMarkdownFileName(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.trim() === value &&
		value.length > 3 &&
		value.toLowerCase().endsWith('.md') &&
		!value.includes('/') &&
		!value.includes('\\') &&
		!value.includes('\0')
	);
}

export type CodingActivityStatus = 'running' | 'waiting' | 'idle' | 'cancelled' | 'failed';

export interface CodingActivitySession {
	readonly id: string;
	readonly chatId: string;
	readonly workspaceId: string;
	readonly harness: string;
	readonly folder: string;
	readonly task: string;
	readonly status: CodingActivityStatus;
	readonly startedAt: string;
	readonly lastEvent?: string;
	readonly changedFiles: readonly string[];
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
