import type {
	AgentHistoryMessage,
	AgentResponseEvent,
} from '@/lib/compat';
import type { UserAttachment } from './state';

export type AgentChatAction =
	| {
			type: 'submit_user_message';
			userMessageId: string;
			agentMessageId: string;
			content: string;
			attachments?: readonly UserAttachment[];
			submittedAtMs?: number;
	  }
	| { type: 'append_user_message'; messageId: string; content: string }
	| { type: 'update_user_message'; messageId: string; content: string }
	| {
			type: 'resubmit_user_message';
			messageId: string;
			userMessageId?: string;
			content: string;
			agentMessageId: string;
			submittedAtMs?: number;
	  }
	| {
			type: 'start_voice_turn';
			userMessageId: string;
			agentMessageId: string;
			runId: string;
			content: string;
			startedAtMs: number;
	  }
	| {
			type: 'apply_response_event';
			event: AgentResponseEvent;
			receivedAtMs: number;
			messageRunId?: string;
	  }
	| { type: 'complete_active'; response: string; completedAtMs?: number; runId?: string }
	| { type: 'cancel_active'; completedAtMs?: number }
	| { type: 'error_active'; errorText: string; completedAtMs?: number; unsent?: boolean }
	| { type: 'mark_unsent'; messageId: string }
	| { type: 'restore_history'; history: AgentHistoryMessage[]; again?: { readonly running?: string } }
	| { type: 'reset' };
