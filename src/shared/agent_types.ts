import type { BotAvatar } from './bot';

export const MODEL_REASONING_EFFORTS = ['none', 'instant', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;

export type ModelReasoningEffort = (typeof MODEL_REASONING_EFFORTS)[number];

export interface AgentRunBudget {
	turns?: number;
	tokens?: number;
}

export const CHAT_TITLE_MAX = 120;
export const MAIN_AGENT_ID = 'main';

export const RUN_BUDGET_QUESTION_ID = 'run-budget';
export const RUN_BUDGET_TOOL_PREFIX = 'run-budget:';

export interface AgentRunBudgetWarning {
	type: 'run_budget_warning';
	unit: 'turns' | 'tokens';
	used: number;
	limit: number;
}

export interface AgentModelRetry {
	type: 'model_retry';
	attempt: number;
	attempts: number;
}

export type AgentRunState =
	| 'idle'
	| 'thinking'
	| 'reasoning'
	| 'using_tools'
	| 'awaiting_input'
	| 'answering'
	| 'completed'
	| 'cancelled'
	| 'error';

export type ReasoningSummaryState = 'pending' | 'running' | 'completed' | 'error';

export type AgentRunStopReason =
	| 'end_turn'
	| 'max_tokens'
	| 'max_iterations'
	| 'max_tool_calls'
	| 'budget_exhausted'
	| 'timeout'
	| 'error'
	| 'cancelled'
	| 'moved';

export type AgentToolResultStatus = 'ok' | 'error' | 'blocked' | 'rejected';

export type AgentToolPermissionDecision = 'approve' | 'reject' | 'approve_always' | 'approve_hour';

export interface AgentToolPermissionScope {
	approvalId: string;
	runId: string;
	toolName: string;
	inputFingerprint: string;
}

export interface AgentUserInputOption {
	label: string;
	description: string;
}

export interface AgentUserInputQuestion {
	id: string;
	header: string;
	question: string;
	options: AgentUserInputOption[];
}

export interface AgentUserInputAnswer {
	questionId: string;
	answer: string;
}

export interface AgentUserInputScope {
	requestId: string;
	runId: string;
	toolCallId: string;
	inputFingerprint: string;
}

export type AgentRunType = 'default' | 'background';

export type AgentContextMode = 'minimal' | 'workspace';

export type AgentToolRisk = 'low' | 'medium' | 'high' | 'critical';

export type AgentToolEffect =
	| 'read'
	| 'write'
	| 'execute'
	| 'external'
	| 'sensor'
	| 'paid'
	| 'persistence';

export type AgentChatbotModelKind = 'textToText' | 'textToSpeech' | 'speechToText';

export type AgentVoiceModelKind = 'realtimeVoice';

export type AgentToolModelKind = 'image' | 'audio' | 'video';

export interface AgentMediaModelSettings {
	providerId: string;
	modelId: string;
	options: Record<string, unknown>;
}

export interface AgentInputFile {
	name: string;
	mimeType: string;
	data: string;
	path?: string;
}

export interface AgentPromptInputCapabilities {
	rules: import('./model_types').PromptAttachmentRule[];
	accept: string;
}

export interface AgentRunOptions {
	runId?: string;
	sessionId?: string;
	workspaceId?: string;
	// The bot the message was written to; it goes to no one else when the chat is no longer that bot's.
	bot?: string;
	reuseLastUserMessage?: boolean;
	draft?: boolean;
	replyTo?: string;
	providerId?: string;
	model?: string;
	modelOptions?: Record<string, unknown>;
	effort?: ModelReasoningEffort;
	contextMode?: AgentContextMode;
	toolsAllow?: string[];
	toolsDeny?: string[];
	files?: AgentInputFile[];
	/** @deprecated Use contextMode. */
	lightContext?: boolean;
}

export interface WorkspaceChangeEvent {
	type: 'rename' | 'change';
	path: string;
}

export interface WorkspaceTreeEntry {
	name: string;
	path: string;
	type: 'file' | 'directory';
	children?: WorkspaceTreeEntry[];
	size?: number;
	createdAt?: string;
	updatedAt?: string;
}

export interface AgentContextUsage {
	providerId: string;
	modelId: string;
	inputTokens: number;
	outputTokens: number;
	estimated: boolean;
	contextWindow?: number;
}

export type AgentCostSource = 'provider' | 'gateway' | 'override' | 'computed' | 'estimated';

export type AgentCostPrecision = AgentCostSource | 'local' | 'unknown';

/** The per 1M token rates a cost was computed from. */
export interface AgentPriceSnapshot {
	input: number;
	output: number;
	cachedInput: number;
	cacheWrite: number;
	from?: string;
	date: string;
	url?: string;
}

export interface AgentCost {
	/** Millionths of `currency`. */
	costMicros?: number;
	currency?: string;
	reportedBy?: AgentCostSource;
	price?: AgentPriceSnapshot;
	/** The model ran on this machine, so the call has no price. */
	local?: boolean;
}

export interface AgentTokenUsage extends AgentCost {
	context?: AgentContextUsage;
	inputTokens?: number;
	outputTokens?: number;
	cachedTokens?: number;
	cacheWriteTokens?: number;
	/** Already part of `outputTokens`. */
	reasoningTokens?: number;
}

/** One model call, as recorded in a session's run trace. */
export interface AgentUsageEvent extends AgentCost {
	sessionId: string;
	runId?: string;
	providerId: string;
	modelId: string;
	ts: string;
	inputTokens: number;
	outputTokens: number;
	cachedTokens: number;
	cacheWriteTokens: number;
	reasoningTokens: number;
}

export interface AgentUsageTotal {
	key: string;
	calls: number;
	/** Calls with neither a cost nor a local model. */
	unknownCalls: number;
	inputTokens: number;
	outputTokens: number;
	cachedTokens: number;
	cacheWriteTokens: number;
	reasoningTokens: number;
	/** Sum over the calls with a cost; absent when none has one. */
	costMicros?: number;
	currency?: string;
	precision: AgentCostPrecision;
}

export interface AgentSpendMonth {
	month: string;
	total: AgentUsageTotal;
	/** Keyed by `provider/model`. */
	models: AgentUsageTotal[];
	/** Keyed by chat id. */
	chats: (AgentUsageTotal & { title: string })[];
}

export interface AgentSpendSummary {
	months: AgentSpendMonth[];
}

export type AgentHistoryContentBlock =
	| {
			type: 'text';
			text: string;
	  }
	| {
			type: 'tool_use';
			toolUseId: string;
			toolName: string;
			toolArgs?: unknown;
			durationMs?: number;
			sent?: string[];
	  }
	| {
			type: 'attachment';
			kind: 'text' | 'image' | 'document';
			name: string;
			mimeType: string;
			bytes: number;
			path?: string;
	  };

export interface AgentHistoryMessage {
	id?: string;
	compaction?: { summary: string };
	runId?: string;
	role: 'user' | 'agent' | 'assistant' | 'tool' | 'summary';
	createdAtMs?: number;
	followUp?: boolean;
	content?: string | null;
	blocks?: AgentHistoryContentBlock[];
	contentBlocks?: AgentHistoryContentBlock[];
	toolUseId?: string;
	isError?: boolean;
	status?: AgentToolResultStatus;
	usage?: AgentTokenUsage;
	model?: string;
	skillIds?: readonly string[];
	rating?: 'good' | 'bad';
	truncated?: boolean;
}

export type AgentSessionCategory = 'main' | 'task' | 'subagent' | 'voice';

export interface ChatCategories {
	categories: { id: string; name: string }[];
	assignments: Record<string, string>;
	collapsed: string[];
}

export interface AgentSessionSummary {
	id: string;
	createdAtMs: number;
	updatedAtMs?: number;
	lastMessageAtMs?: number;
	title: string;
	pinned?: boolean;
	archived?: boolean;
	category: AgentSessionCategory;
	runStatus?: 'queued' | 'running' | 'cancelling';
	// Work the user paused in a bot's chat, until they let it go on.
	paused?: true;
	// Who started this bot chat when it was not the user: "main", a bot id, "remote:" and an account, or what started the bot's own run.
	// Such chats show only in the bot's history and cannot be written in, unless they run in a terminal.
	delegatedBy?: string;
	bot?: string;
	channel?: string;
	channelId?: string;
	// The account a channel's chat runs on, such as a Telegram bot's @name.
	account?: string;
	// Set on a chat listed from a workspace other than the window's: that workspace's id.
	workspace?: string;
	// The coding agent's program a bot's terminal chat runs, or the user's own shell.
	program?: import('./terminal').ChatProgram;
	// The coding agent that answers in the chat in place of a model, by its id.
	harness?: string;
	// What the chat waits on the user for: a permission or a question of its coding agent, or of a bot it handed work to.
	needs?: string;
}

export interface AgentRunInsights {
	firstTokenMs?: number;
	turns?: number;
	inputTokens?: number;
	outputTokens?: number;
	cachedTokens?: number;
	costUsd?: number;
	/** List-price date when any part of `costUsd` is computed from list prices. */
	costPriceDate?: string;
	costPrecision?: AgentCostPrecision;
	steps: {
		kind: 'model' | 'tool';
		purpose?: 'compaction' | 'subagent' | 'memory' | 'media';
		name: string;
		offsetMs?: number;
		durationMs?: number;
	}[];
}

export interface AgentSpendReport {
	totalCostUsd: number;
	reportedRunCount: number;
	estimatedRunCount: number;
	byMonth: { month: string; costUsd: number; runCount: number }[];
	byProvider: { providerId: string; costUsd: number; inputTokens: number; outputTokens: number; runCount: number }[];
	bySession: { sessionId: string; title: string; costUsd: number; inputTokens: number; outputTokens: number; runCount: number }[];
}

export interface AgentSessionSearchResult {
	id: string;
	title: string;
	lastMessageAtMs: number;
	archived: boolean;
	snippets: string[];
	position: number;
}

export interface AgentSessionSnapshot {
	messages: AgentHistoryMessage[];
	channel?: boolean;
	// Set for a bot chat the user did not start; see AgentSessionSummary.
	delegatedBy?: string;
	// Such a chat can be written in while a coding agent waits on an answer from it.
	asking?: boolean;
	// The coding agent that answers in this chat, when its bot runs on one; the chat's model is not used then.
	// folder is where it works: the bot's own, else the workspace files; terminal shows program, which the chat was started with, in
	// place of the chat, on a bot on a model too.
	harness?: { id: string; name: string; modelId?: string; folder?: string; terminal?: boolean; program?: string };
	// The bot the chat belongs to.
	bot?: { id: string; name: string; avatar: BotAvatar; folder?: string; transcription?: { providerId: string; modelId: string }; skills?: readonly string[] };
	activeRun?: {
		runId: string;
		message?: string;
		status: 'queued' | 'running' | 'cancelling';
		events: AgentResponseEvent[];
	};
}

export type AgentCompactSessionResult =
	| { status: 'compacted'; retainedMessages: number; removedMessages: number }
	| { status: 'not_needed'; retainedMessages: number; removedMessages: 0 };

export type AgentCapabilityServiceKind = 'tool' | 'connector' | 'mcp';

export interface AgentToolCapabilitySummary {
	name: string;
	displayName?: string;
	serviceKind: AgentCapabilityServiceKind;
	serviceId?: string;
}

// Where one subagent of a running subagent call is: its status, how many tool calls it made and the tool it uses now.
export interface AgentSubagentProgress {
	status: 'working' | 'completed' | 'cancelled' | 'failed' | 'exhausted';
	toolCalls: number;
	tool?: string;
}

export interface AgentSubagentUpdate extends AgentSubagentProgress {
	toolCallId: string;
	taskId: string;
}

export interface AgentSelectedSkillSummary {
	name: string;
	reason: string;
}

export type AgentIntentResolutionStatus = 'recognized' | 'ambiguous' | 'missing_slots' | 'unknown';

export interface AgentIntentAlternativeSummary {
	name: string;
	confidence?: number;
	reason?: string;
}

export interface AgentIntentSlotSummary {
	name: string;
	value?: unknown;
	missing?: boolean;
	reason?: string;
}

export interface AgentIntentResolutionSummary {
	name: string;
	status: AgentIntentResolutionStatus;
	confidence?: number;
	reason?: string;
	alternatives?: AgentIntentAlternativeSummary[];
	slots?: AgentIntentSlotSummary[];
}

export type AgentCapabilityDecisionMode =
	| 'direct_answer'
	| 'use_tools'
	| 'use_skills'
	| 'use_tools_and_skills';

export interface AgentCapabilityDecisionSummary {
	mode: AgentCapabilityDecisionMode;
	reason: string;
}

export interface AgentCapabilityServiceSummary {
	name: string;
	serviceKind: AgentCapabilityServiceKind;
	serviceId?: string;
	displayName?: string;
}

export interface AgentRouteResolutionSummary {
	target: AgentCapabilityDecisionMode;
	reason: string;
	serviceKinds?: AgentCapabilityServiceKind[];
	requiredApprovals?: string[];
}

export interface AgentCapabilityResolutionSummary {
	tools: string[];
	services?: AgentCapabilityServiceSummary[];
	skills: AgentSelectedSkillSummary[];
	directAnswer: boolean;
	decision: AgentCapabilityDecisionSummary;
	intent?: AgentIntentResolutionSummary;
	route?: AgentRouteResolutionSummary;
}

export interface AgentFollowUp {
	id: string;
	text: string;
}

export type AgentRunStreamEvent =
	| { type: 'history_compacted'; userIndex: number; summary: string }
	| { type: 'follow_up'; id: string; text: string }
	| {
			type: 'run_started';
			sessionId: string;
			skillIds?: readonly string[];
	  }
	| { type: 'run_state'; state: AgentRunState; label?: string; keyProvider?: string }
	| {
			type: 'model_selected';
			model: string;
			effort?: ModelReasoningEffort;
	  }
	| AgentRunBudgetWarning
	| AgentModelRetry
	| { type: 'context_usage'; context: AgentContextUsage }
	| { type: 'model_usage'; usage?: AgentTokenUsage }
	| { type: 'capability_resolution_start' }
	| ({ type: 'capability_resolution_result' } & AgentCapabilityResolutionSummary)
	| {
			type: 'reasoning_summary';
			id: string;
			title: string;
			summary: string;
			state: ReasoningSummaryState;
	  }
	| { type: 'text_delta'; delta: string }
	| ({
			type: 'tool_call_start';
			iteration: number;
			toolCallId: string;
			toolName: string;
	  } & AgentToolCapabilitySummary)
	| ({
			type: 'tool_call_args_delta';
			iteration: number;
			toolCallId: string;
			toolName: string;
			jsonDelta: string;
			argsText: string;
	  } & Partial<AgentToolCapabilitySummary>)
	| ({
			type: 'tool_call_input';
			iteration: number;
			toolCallId: string;
			toolName: string;
			input: unknown;
			argsText: string;
	  } & Partial<AgentToolCapabilitySummary>)
	| {
			type: 'tool_permission_request';
			approvalId: string;
			toolCallId: string;
			toolName: string;
			input: unknown;
			mode: 'ask';
			targets: string[];
			reason:
				| 'outside_trusted_location'
				| 'host_execution'
				| 'destructive_operation'
				| 'sensitive_operation'
				| 'network_access'
				| 'credential_file'
				| 'plugin_capabilities';
			persistable: boolean;
			timed: boolean;
			allowOnce: boolean;
			expiresAt: string;
			inputFingerprint: string;
			detail?: string;
			spoken?: boolean;
	  }
	| { type: 'tool_permission_result'; toolCallId: string }
	| {
			type: 'user_input_request';
			requestId: string;
			toolCallId: string;
			questions: AgentUserInputQuestion[];
			expiresAt: string;
			inputFingerprint: string;
	  }
	| {
			type: 'user_input_result';
			requestId: string;
			toolCallId: string;
			status: 'resolved' | 'interrupted';
			answers: AgentUserInputAnswer[];
	  }
	| ({
			type: 'tool_call_result';
			iteration: number;
			toolCallId: string;
			toolName: string;
			input: unknown;
			output: unknown;
			outputText: string;
			status: AgentToolResultStatus;
			durationMs: number;
			sent?: string[];
			grant?: 'timed' | 'standing';
			errorText?: string;
	  } & AgentToolCapabilitySummary)
	| ({ type: 'subagent_progress' } & AgentSubagentUpdate)
	| {
			type: 'run_finished';
			stopReason: AgentRunStopReason;
			outputChars: number;
			usage?: AgentTokenUsage;
			unsaved?: boolean;
	  };

export type AgentResponseEvent = AgentRunStreamEvent & {
	agentId: string;
	runId: string;
	seq?: number;
};
