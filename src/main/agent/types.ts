import type { z } from 'zod';
import type { LlmEvent } from '../models/adapters/llm';
import type { SkillDiagnostic } from '../../shared/skills_types';
import type { AgentToolReference, AgentToolProfileId } from '../../shared/agent_tools';
import type { ToolCategory } from './tools/category';
import type { Workspace } from '../workspaces/types';

export type { ToolCategory } from './tools/category';

export interface Config {
	location: string;
	workspace: Workspace;
}

export type MessageRole = 'system' | 'user' | 'assistant' | 'summary';

export interface ToolResult {
	content: MessageContent;
	isError?: boolean;
	authorizationRequired?: { serverId: string; serverName: string };
}

export interface ToolCall {
	id: string;
	name: string;
	args: Record<string, unknown>;
	// The arguments as the model sent them: hidden values are still placeholders.
	masked?: Record<string, unknown>;
	result?: ToolResult;
	durationMs?: number;
	sent?: string[];
}

export interface JSONSchema {
	type?: string;
	properties?: Record<string, unknown>;
	required?: string[];
	items?: unknown;
	description?: string;
	enum?: unknown[];
	additionalProperties?: boolean | unknown;
	[k: string]: unknown;
}

export interface Tool {
	readonly id: string;
	readonly category: ToolCategory;
	readonly name: string;
	readonly description: string;
	readonly schema: JSONSchema;
	readonly inputExamples?: readonly Record<string, unknown>[];
	readonly timeoutMs: number;
	readonly maxOutputBytes: number;
	readonly readOnly?: boolean;
	readonly capability?:
		| import('./execution/capability').ToolCapability
		| ((
				input: Record<string, unknown>
		  ) => import('./execution/capability').ToolCapability | undefined);
	readonly access?: (input: Record<string, unknown>) => import('./permissions').ToolAccess;
	readonly policy?: AgentToolReference;
	readonly deferred?: boolean;
	parseInput(input: unknown): Record<string, unknown>;
	run(input: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> | unknown;
}

export type ToolConfig<T extends z.ZodType> = {
	id: string;
	category: ToolCategory;
	name: string;
	description: string;
	inputExamples?: readonly unknown[];
	timeoutMs?: number;
	maxOutputBytes?: number;
	readOnly?: boolean;
	capability?: import('./execution/capability').ToolCapability;
	access?: (input: z.infer<T>) => import('./permissions').ToolAccess;
	policy?: AgentToolReference;
	inputSchema: T;
	execute: (input: z.infer<T>, signal?: AbortSignal) => Promise<unknown> | unknown;
};

export type JsonToolConfig = {
	id: string;
	category: ToolCategory;
	name: string;
	description: string;
	inputExamples?: readonly unknown[];
	timeoutMs?: number;
	maxOutputBytes?: number;
	readOnly?: boolean;
	capability?: import('./execution/capability').ToolCapability;
	policy?: AgentToolReference;
	parseInput?: (input: unknown) => Record<string, unknown>;
	schema: JSONSchema;
	execute: (input: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown;
};

export interface MessageContentBlock {
	type: string;
	[key: string]: unknown;
}

export type MessageContent = string | MessageContentBlock[];

export interface Message {
	compaction?: { summary: string };
	runId?: string;
	role: MessageRole;
	content: MessageContent;
	toolCalls?: ToolCall[];
	usage?: SessionUsage;
	createdAtMs?: number;
	followUp?: boolean;
	model?: string;
	skillIds?: readonly string[];
	rating?: 'good' | 'bad';
	truncated?: boolean;
}

import type {
	SessionCategory,
	SessionInput,
	SessionResult,
	SessionResultSubtype,
	SessionTurn,
	SessionUsage,
} from './session/session_types';

export type {
	SessionCategory,
	SessionInput,
	SessionResult,
	SessionResultSubtype,
	SessionTurn,
	SessionUsage,
};

export type RunSignal = {
	sessionId: string;
	category: SessionCategory;
	windowId?: number;
	workspaceId: string;
} & (
	| { phase: 'started' }
	| { phase: 'waiting'; reason: 'approval' | 'question' }
	| {
			phase: 'finished';
			stopReason: import('../../shared/agent_types').AgentRunStopReason;
			text: string;
	  }
);

export type RuntimeModelEvent = LlmEvent;

export type RuntimeOutput = SessionResult;

type RuntimeInputBase = Pick<
	SessionInput,
	| 'sessionId'
	| 'messages'
	| 'model'
	| 'effort'
	| 'maxTurns'
	| 'maxIterations'
	| 'files'
	| 'promptCapabilities'
	| 'deferPersist'
> & {
	legacySessionId?: string;
	runId: string;
	task: string;
	message: string;
	providerId?: string;
	agentId: string;
	contextMode: 'minimal' | 'workspace';
	toolProfile?: AgentToolProfileId;
	toolsDeny?: string[];
	// A bot's name and system prompt, added to the system prompt as its role.
	botPrompt?: string;
	// What the bot's other sessions are doing now, for the run's context; a bot on a coding agent gets its own note.
	botNote?: string;
	// The bot works on a task from another user's bot: nothing it would have to ask for is allowed.
	botRemote?: boolean;
	// The skills a bot may load; unset leaves every skill.
	botSkills?: readonly string[];
	// The tools a bot asks the user for first.
	botAsk?: readonly string[];
	// The bot's chat with the user, also while it goes on without a window that started it: what must ask asks there.
	botChat?: boolean;
	// A chat that came from a channel, where nobody can approve anything: a call that would ask runs.
	granted?: boolean;
	channel?: { id: string; note: string; sender: boolean };
	// The MCP tools a bot may use, each as mcp__<server id>__<tool name>; left out for a run that is not a bot's.
	botMcp?: readonly string[];
	// The coding agent a bot runs on in place of a model.
	botHarness?: import('../../shared/bot').Bot['harness'];
	// The coding agent's turn ran on while the app was closed; the run follows it from there.
	attach?: boolean;
	approvalWindowId?: number;
	explicitSkill?: string;
	unloadSkill?: string;
	scope?: import('./execution/scope').ExecutionScope;
	followUps?: () => import('../../shared/agent_types').AgentFollowUp[];
};

export type RuntimeInput = RuntimeInputBase &
	({ type: 'default'; toolsAllow?: string[] } | { type: 'background'; toolsAllow?: string[] });

export interface RuntimeModelRoute {
	task: string;
	model: string;
}

export interface RuntimePrompt {
	system: string;
	prompt: string;
	messages: Message[];
}

export interface RuntimePerception {
	prompt: RuntimePrompt;
	model: string;
	maxTokens: number;
	maxRetries: number;
	maxIterations: number;
	tools: Tool[];
	signal?: AbortSignal;
}

export interface McpDiscoveryIssue {
	serverId: string;
	phase: 'connect' | 'list' | 'schema' | 'limit';
	toolName?: string;
}

export interface McpDiscoveryDiagnostics {
	configuredServers: number;
	enabledServers: number;
	connectedServers: number;
	listedTools: number;
	loadedTools: number;
	rejectedTools: number;
	truncated: boolean;
	failures: McpDiscoveryIssue[];
}

export type RuntimeEvent =
	| { type: 'history_compacted'; userIndex: number; summary: string }
	| import('../../shared/agent_types').AgentRunBudgetWarning
	| import('../../shared/agent_types').AgentModelRetry
	| RuntimeModelEvent
	| { type: 'context_usage'; context: import('../../shared/agent_types').AgentContextUsage }
	| { type: 'provider_queue_metrics'; providerId: string; queueDelayMs: number; attempt: number }
	| { type: 'run_error'; message: string; keyProvider?: string }
	| { type: 'follow_up'; id: string; text: string }
	| { type: 'capability_resolution_start' }
	| {
			type: 'capability_resolution_result';
			tools: Array<{ id: string; name: string }>;
			serviceIds: string[];
			latencyMs?: number;
	  }
	| {
			type: 'run_started';
			runId?: string;
			sessionId: string;
			model: string;
			providerId: string;
			tools: string[];
			mcpDiscovery?: McpDiscoveryDiagnostics;
			skillDiagnostics?: readonly SkillDiagnostic[];
			skillActivations?: { id: string; name: string; hash: string; version?: string }[];
	  }
	| {
			type: 'user_input_request';
			requestId: string;
			toolCallId: string;
			questions: import('../../shared/agent_types').AgentUserInputQuestion[];
			expiresAt: string;
			inputFingerprint: string;
	  }
	| {
			type: 'user_input_result';
			requestId: string;
			toolCallId: string;
			status: 'resolved' | 'interrupted';
			answers: import('../../shared/agent_types').AgentUserInputAnswer[];
	  }
	| { type: 'assistant_message'; content: string; toolCalls: ToolCall[] }
	| {
			type: 'tool_call_start';
			toolCallId: string;
			toolName: string;
			input: Record<string, unknown>;
	  }
	| {
			type: 'tool_permission_request';
			approvalId: string;
			toolCallId: string;
			toolName: string;
			input: Record<string, unknown>;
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
			spoken?: boolean;
	  }
	| {
			type: 'tool_call_end';
			toolCallId: string;
			toolName: string;
			input: Record<string, unknown>;
			output: unknown;
			isError?: boolean;
			durationMs: number;
			sent?: string[];
			permissionOutcome?: 'allow' | 'deny' | 'approve' | 'approve_hour' | 'approve_always' | 'reject';
			grant?: 'timed' | 'standing';
	  }
	| { type: 'run_finished'; result: RuntimeOutput };
