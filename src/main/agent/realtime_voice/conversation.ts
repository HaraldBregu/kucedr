import {
	addAssistantMessage,
	appendRun,
	addToolResults,
	createSessionState,
	init,
	insertUserMessage,
	persist,
	SessionCoordinator,
	releaseSession,
} from '../session';
import { randomUUID } from 'node:crypto';
import type { Config, Message, ToolCall } from '../types';
import type { RealtimeVoiceHistoryMessage } from '../../models/adapters/realtime_voice';
import { realtimeVoiceHistory } from './history';
import { isAnonymous } from '../session/session_is_anonymous';
import { loadMessagesBySessionId } from '../session/session_load_messages_by_session_id';
import { pendingAnonymous } from '../session/session_pending_anonymous';
import type { MemoryRoute, MemoryService } from '../../../shared/memory_types';

export interface RealtimeVoiceConversation {
	readonly persistenceSessionId?: string;
	readonly signal?: AbortSignal;
	dispose?(): void;
	readonly history: readonly RealtimeVoiceHistoryMessage[];
	beginUserTurn(itemId: string): void;
	finalizeUserTurn(itemId: string, transcript: string): void;
	addAssistantTranscript(transcript: string): void;
	addToolCall(toolCall: ToolCall): void;
	addToolResult(toolCall: ToolCall): void;
	addUsage(providerId: string, model: string, usage: Record<string, unknown>): void;
}

interface PendingUserTurn {
	index: number;
	begun: boolean;
	transcript?: string;
}

export type RealtimeVoiceConversationFactory = (
	chatSessionId: string,
	modelId: string
) => RealtimeVoiceConversation;

export function realtimeVoiceConversationFactory(
	config: Config,
	coordinator = new SessionCoordinator(),
	memory?: MemoryService,
	route?: MemoryRoute
): RealtimeVoiceConversationFactory {
	return (chatSessionId, modelId) => {
		const state = createSessionState();
		const voiceSessionId = randomUUID();
		const anonymous = isAnonymous(config.workspace.sessions, chatSessionId);
		if (anonymous) pendingAnonymous.add(voiceSessionId);
		const pendingUserTurns = new Map<string, PendingUserTurn>();
		const finalizedUserTurns = new Map<string, Message>();
		init(
			state,
			config,
			{ task: 'voice', message: '', sessionId: voiceSessionId, model: modelId, deferPersist: true },
			'voice',
			coordinator
		);
		// Nothing is written until something is said, and then in the messages themselves, not as pending ones.
		state.pendingMessages = undefined;
		if (state.lease) state.messages = state.lease.messages;
		const contextMessages = loadMessagesBySessionId(chatSessionId, config.workspace.sessions, false);
		const toolCalls = new Map<string, ToolCall>();
		const completedToolCalls = new Set<string>();
		const capture = () => {
			if (anonymous) return;
			void memory?.capture(voiceSessionId, state.messages, route).catch(() => undefined);
		};
		for (const message of state.messages) {
			for (const toolCall of message.toolCalls ?? []) {
				toolCalls.set(toolCall.id, toolCall);
				if (toolCall.result) completedToolCalls.add(toolCall.id);
			}
		}
		return {
			persistenceSessionId: voiceSessionId,
			signal: state.lease?.signal,
			dispose: () => {
				capture();
				releaseSession(state);
			},
			history: realtimeVoiceHistory(contextMessages),
			beginUserTurn: (itemId) => {
				if (state.lease && !state.lease.active) return;
				if (finalizedUserTurns.has(itemId)) return;
				const turn = pendingUserTurns.get(itemId) ?? {
					index: state.messages.length,
					begun: false,
				};
				if (turn.begun) return;
				turn.begun = true;
				pendingUserTurns.set(itemId, turn);
				if (!turn.transcript) return;
				insertUserMessage(state, turn.index, turn.transcript);
				finalizedUserTurns.set(itemId, state.messages[turn.index]);
				capture();
				pendingUserTurns.delete(itemId);
				for (const pending of pendingUserTurns.values()) {
					if (pending.index >= turn.index) pending.index += 1;
				}
			},
			finalizeUserTurn: (itemId, transcript) => {
				if (state.lease && !state.lease.active) return;
				const finalized = finalizedUserTurns.get(itemId);
				if (finalized) {
					if (finalized.content === transcript) return;
					finalized.content = transcript;
					persist(state);
					capture();
					return;
				}
				const turn = pendingUserTurns.get(itemId) ?? {
					index: state.messages.length,
					begun: false,
				};
				turn.transcript = transcript;
				pendingUserTurns.set(itemId, turn);
				if (!turn.begun) return;
				insertUserMessage(state, turn.index, transcript);
				finalizedUserTurns.set(itemId, state.messages[turn.index]);
				capture();
				pendingUserTurns.delete(itemId);
				for (const pending of pendingUserTurns.values()) {
					if (pending.index >= turn.index) pending.index += 1;
				}
			},
			addUsage: (providerId, model, usage) =>
				appendRun(state, { type: 'model_call_end', purpose: 'voice', providerId, model, usage }),
			addAssistantTranscript: (transcript) => {
				addAssistantMessage(state, transcript, []);
				capture();
			},
			addToolCall: (toolCall) => {
				if (state.lease && !state.lease.active) return;
				if (toolCalls.has(toolCall.id)) return;
				toolCalls.set(toolCall.id, toolCall);
				addAssistantMessage(state, '', [toolCall]);
			},
			addToolResult: (toolCall) => {
				if (state.lease && !state.lease.active) return;
				if (!toolCall.result || completedToolCalls.has(toolCall.id)) return;
				let persisted = toolCalls.get(toolCall.id);
				if (!persisted) {
					persisted = toolCall;
					toolCalls.set(toolCall.id, persisted);
					addAssistantMessage(state, '', [persisted]);
				} else if (persisted !== toolCall) {
					persisted.name = toolCall.name;
					persisted.args = toolCall.args;
					persisted.result = toolCall.result;
				}
				completedToolCalls.add(toolCall.id);
				addToolResults(state, [persisted]);
			},
		};
	};
}
