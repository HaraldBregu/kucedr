import type { AgentHistoryContentBlock, AgentRunState, AgentUserInputQuestion, AgentUserInputScope } from '@/lib/compat';
import type { AgentToolPart } from './tool-parts';

export type { AgentRunState, AgentToolPart };
export type UserAttachment = Extract<AgentHistoryContentBlock, { type: 'attachment' }> & {
	readonly file?: File;
};

export interface UserMessage {
	readonly compaction?: { readonly summary: string };
	readonly id: string;
	readonly role: 'user';
	readonly type: 'user';
	readonly content: string;
	readonly attachments?: readonly UserAttachment[];
	readonly followUp?: boolean;
	readonly createdAtMs?: number;
	readonly position?: number;
}

export interface SummaryMessage {
	readonly id: string;
	readonly role: 'summary';
	readonly type: 'summary';
	readonly content: string;
}

export interface PendingToolPermission {
	readonly approvalId: string;
	readonly runId: string;
	readonly toolCallId: string;
	readonly toolName: string;
	readonly inputFingerprint: string;
	readonly input: unknown;
	readonly targets: readonly string[];
	readonly reason:
		| 'outside_trusted_location'
		| 'host_execution'
		| 'destructive_operation'
		| 'sensitive_operation'
		| 'network_access'
		| 'credential_file'
		| 'plugin_capabilities';
	readonly persistable: boolean;
	readonly timed: boolean;
	readonly allowOnce: boolean;
	readonly expiresAt: string;
	readonly spoken?: boolean;
}

export interface PendingUserInput extends AgentUserInputScope {
	readonly questions: readonly AgentUserInputQuestion[];
	readonly expiresAt: string;
}

export interface AgentMessage {
	readonly id: string;
	readonly role: 'agent';
	readonly type: 'agent';
	readonly content: string;
	readonly runId?: string;
	readonly model?: string;
	readonly skillIds?: readonly string[];
	readonly state: AgentRunState;
	readonly tools: readonly AgentToolPart[];
	readonly budgetWarning?: { readonly unit: 'turns' | 'tokens'; readonly used: number; readonly limit: number };
	readonly retry?: { readonly attempt: number; readonly attempts: number };
	readonly pendingPermission?: PendingToolPermission;
	readonly pendingUserInput?: PendingUserInput;
	readonly errorText?: string;
	readonly keyProvider?: string;
	readonly startedAtMs?: number;
	readonly completedAtMs?: number;
	readonly contextUsage?: import('@shared/agent_types').AgentContextUsage;
	readonly inputTokens?: number;
	readonly outputTokens?: number;
	readonly cachedTokens?: number;
	readonly rating?: 'good' | 'bad';
	readonly truncated?: boolean;
	readonly settledOutputTokens?: number;
	readonly streamedChars?: number;
	readonly toolSelection?: {
		readonly state: 'selecting' | 'selected';
		readonly names: readonly string[];
	};
}

export type HomeChatMessage = UserMessage | AgentMessage | SummaryMessage;

export interface AgentChatState {
	readonly messages: readonly HomeChatMessage[];
	readonly activeAgentId?: string;
	readonly activeRunId?: string;
	readonly pendingTurnOutputTokens?: number;
}

export const WELCOME_MESSAGE_ID = 'agent-welcome';

export const welcomeMessage: AgentMessage = {
	id: WELCOME_MESSAGE_ID,
	role: 'agent',
	type: 'agent',
	content:
		'Ready when you are. Ask Kucedr to inspect code, make a change, explain a file, or help plan the next step.',
	state: 'idle',
	tools: [],
};

export const initialAgentChatState: AgentChatState = {
	messages: [welcomeMessage],
};
