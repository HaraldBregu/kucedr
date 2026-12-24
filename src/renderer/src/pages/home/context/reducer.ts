import i18next from 'i18next';
import type { AgentHistoryMessage, AgentResponseEvent, AgentToolCallStatus } from '@/lib/compat';
import { mainCall } from '@shared/main_call';
import { RUN_BUDGET_TOOL_PREFIX } from '@shared/agent_types';
import type { AgentChatAction } from './actions';
import { carry } from './carry';
import {
	applyAgentResponseEventToTools,
	type AgentToolPart,
	agentToolPartFromHistoryBlock,
	updateAgentToolPart,
} from './tool-parts';
import {
	initialAgentChatState,
	welcomeMessage,
	type AgentChatState,
	type AgentMessage,
	type HomeChatMessage,
	type UserAttachment,
	type UserMessage,
} from './state';

function isAgentMessage(message: HomeChatMessage): message is AgentMessage {
	return message.role === 'agent' && message.type === 'agent';
}

function createUserMessage(
	id: string,
	content: string,
	attachments: readonly UserAttachment[] = [],
	followUp = false,
	createdAtMs?: number
): UserMessage {
	return {
		id,
		role: 'user',
		type: 'user',
		content,
		...(attachments.length > 0 ? { attachments } : {}),
		...(followUp ? { followUp } : {}),
		...(createdAtMs !== undefined ? { createdAtMs } : {}),
	};
}

function createAgentMessage(id: string, runId?: string, startedAtMs?: number): AgentMessage {
	return {
		id,
		role: 'agent',
		type: 'agent',
		content: '',
		runId,
		state: 'thinking',
		tools: [],
		startedAtMs,
	};
}

function updateAgentMessage(
	state: AgentChatState,
	messageId: string,
	update: (message: AgentMessage) => AgentMessage
): AgentChatState {
	return {
		...state,
		messages: state.messages.map((message) =>
			message.id === messageId && isAgentMessage(message) ? update(message) : message
		),
	};
}

function activeAgent(state: AgentChatState): AgentMessage | undefined {
	return state.messages.find(
		(message) => message.id === state.activeAgentId && isAgentMessage(message)
	) as AgentMessage | undefined;
}

function ensureAgentForRun(
	state: AgentChatState,
	runId: string
): { state: AgentChatState; message: AgentMessage } {
	const current = activeAgent(state);
	if (current) {
		if (current.runId && current.runId !== runId) return { state, message: current };
		const nextMessage = current.runId ? current : { ...current, runId };
		if (nextMessage === current) return { state, message: current };
		const nextState = updateAgentMessage(state, current.id, () => nextMessage);
		return { state: { ...nextState, activeRunId: runId }, message: nextMessage };
	}

	const existing = state.messages.find(
		(message) => isAgentMessage(message) && message.runId === runId
	) as AgentMessage | undefined;
	if (existing) {
		return {
			state: { ...state, activeAgentId: existing.id, activeRunId: runId },
			message: existing,
		};
	}

	const message = createAgentMessage(`agent-${runId}`, runId);
	return {
		state: {
			...state,
			messages: [...state.messages, message],
			activeAgentId: message.id,
			activeRunId: runId,
		},
		message,
	};
}

function isTerminalRunState(state: AgentMessage['state']): boolean {
	return state === 'completed' || state === 'cancelled' || state === 'error';
}

function settleRunningTools(tools: readonly AgentToolPart[], failed = false): AgentToolPart[] {
	return tools.map((tool) =>
		tool.state === 'input-streaming' || tool.state === 'input-available'
			? failed
				? { ...tool, state: 'output-error' as const, status: 'error' as const }
				: { ...tool, state: 'output-available' as const }
			: tool
	);
}

function applyResponseEvent(
	state: AgentChatState,
	event: AgentResponseEvent,
	receivedAtMs: number,
	messageRunId = event.runId
): AgentChatState {
	if (state.activeRunId && state.activeRunId !== messageRunId) return state;
	const ensured = ensureAgentForRun(state, messageRunId);
	if (ensured.message.runId && ensured.message.runId !== messageRunId) return state;

	if (event.type === 'run_budget_warning') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			budgetWarning: { unit: event.unit, used: event.used, limit: event.limit },
		}));
	}

	if (event.type === 'model_retry') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			retry: { attempt: event.attempt, attempts: event.attempts },
		}));
	}

	if (event.type === 'history_compacted') {
		let userIndex = 0;
		return {
			...ensured.state,
			messages: ensured.state.messages.map((message) =>
				message.role === 'user' && userIndex++ === event.userIndex
					? { ...message, compaction: { summary: event.summary } }
					: message
			),
		};
	}

	if (event.type === 'follow_up') {
		const settled = updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			state: 'completed',
			tools: settleRunningTools(message.tools),
			completedAtMs: receivedAtMs,
		}));
		const agentMessage = createAgentMessage(`agent-${event.id}`, messageRunId, receivedAtMs);
		return {
			...settled,
			messages: [
				...settled.messages,
				createUserMessage(`user-${event.id}`, event.text, [], true),
				agentMessage,
			],
			activeAgentId: agentMessage.id,
		};
	}

	if (event.type === 'run_state') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			runId: messageRunId,
			state: event.state,
			errorText: event.state === 'error' ? (event.label ?? message.errorText) : message.errorText,
			keyProvider: event.state === 'error' ? event.keyProvider : undefined,
			startedAtMs: message.startedAtMs ?? receivedAtMs,
			completedAtMs: isTerminalRunState(event.state) ? receivedAtMs : message.completedAtMs,
		}));
	}

	if (event.type === 'run_started') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			...(event.skillIds ? { skillIds: event.skillIds } : {}),
		}));
	}
	if (event.type === 'capability_resolution_start') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			state: 'thinking',
			toolSelection: { state: 'selecting', names: [] },
		}));
	}
	if (event.type === 'capability_resolution_result') {
		const names = [
			...(event.services ?? [])
				.filter((service) => service.serviceKind === 'mcp')
				.map((service) => service.displayName ?? service.name),
			...(event.services ?? [])
				.filter((service) => service.serviceKind !== 'mcp')
				.map((service) => service.displayName ?? service.name),
		];
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			state: 'thinking',
			toolSelection:
				names.length > 0 ? { state: 'selected', names: [...new Set(names)] } : undefined,
		}));
	}

	if (event.type === 'reasoning_summary') {
		return ensured.state;
	}

	if (event.type === 'tool_permission_request') {
		return updateAgentMessage(
			{ ...ensured.state, activeAgentId: ensured.message.id, activeRunId: messageRunId },
			ensured.message.id,
			(message) => ({
				...message,
				runId: messageRunId,
				pendingPermission: {
					approvalId: event.approvalId,
					runId: event.runId,
					toolCallId: event.toolCallId,
					toolName: event.toolName,
					inputFingerprint: event.inputFingerprint,
					input: event.input,
					targets: event.targets,
					reason: event.reason,
					persistable: event.persistable,
					timed: event.timed,
					allowOnce: event.allowOnce,
					expiresAt: event.expiresAt,
				},
				startedAtMs: message.startedAtMs ?? receivedAtMs,
			})
		);
	}

	if (event.type === 'tool_permission_result') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) =>
			message.pendingPermission?.toolCallId === event.toolCallId
				? { ...message, pendingPermission: undefined }
				: message
		);
	}

	if (event.type === 'user_input_request') {
		return updateAgentMessage(
			{ ...ensured.state, activeAgentId: ensured.message.id, activeRunId: messageRunId },
			ensured.message.id,
			(message) => {
				const tool = message.tools.find((candidate) => candidate.toolCallId === event.toolCallId);
				const screenSource =
					tool?.type === 'select_screen_source' ||
					(tool?.type === 'application' &&
						(tool.input as { action?: unknown } | null | undefined)?.action === 'record_select_source');
				const mcpAuthorization = tool?.type === 'request_mcp_authorization';
				return {
					...message,
					state: 'awaiting_input',
					budgetWarning: event.toolCallId.startsWith(RUN_BUDGET_TOOL_PREFIX) ? undefined : message.budgetWarning,
					tools: updateAgentToolPart(message.tools, event.toolCallId, {
						type: mcpAuthorization ? 'request_mcp_authorization' : screenSource ? 'select_screen_source' : 'ask',
						state: 'input-available',
						input: screenSource || mcpAuthorization ? tool?.input : { questions: event.questions },
					}),
					pendingUserInput: {
						requestId: event.requestId,
						runId: event.runId,
						toolCallId: event.toolCallId,
						inputFingerprint: event.inputFingerprint,
						questions: event.questions,
						expiresAt: event.expiresAt,
					},
				};
			}
		);
	}

	if (event.type === 'user_input_result') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => {
			const mcpAuthorization =
				message.tools.find((tool) => tool.toolCallId === event.toolCallId)?.type ===
				'request_mcp_authorization';
			if (mcpAuthorization) return { ...message, pendingUserInput: undefined };
			const screenSource =
				message.tools.find((tool) => tool.toolCallId === event.toolCallId)?.type ===
				'select_screen_source';
			const output = screenSource
				? {
						status: event.status,
						sourceId: event.answers.find((answer) => answer.questionId === 'screen-source')?.answer,
					}
				: { status: event.status, answers: event.answers };
			return {
				...message,
				pendingUserInput: undefined,
				tools: updateAgentToolPart(message.tools, event.toolCallId, {
					type: screenSource ? 'select_screen_source' : 'ask',
					state: event.status === 'resolved' ? 'output-available' : 'output-error',
					output,
					outputText: JSON.stringify(output),
				}),
			};
		});
	}

	if (event.type === 'model_selected') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({ ...message, model: event.model }));
	}

	if (event.type === 'context_usage') {
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message, contextUsage: event.context, streamedChars: 0,
		}));
	}

	if (event.type === 'model_usage') {
		const turnOutputTokens = event.usage?.outputTokens;
		const nextState = turnOutputTokens === undefined && !event.usage?.context
			? ensured.state
			: updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
				...message,
				contextUsage: event.usage?.context ?? message.contextUsage,
				settledOutputTokens: turnOutputTokens === undefined ? message.settledOutputTokens : (message.settledOutputTokens ?? 0) + turnOutputTokens,
				streamedChars: 0,
			}));
		return { ...nextState, pendingTurnOutputTokens: turnOutputTokens };
	}

	if (event.type === 'run_finished') {
		if (!event.usage && event.stopReason !== 'max_tokens') return ensured.state;
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({
			...message,
			inputTokens: event.usage?.inputTokens ?? message.inputTokens,
			outputTokens: event.usage?.outputTokens ?? message.outputTokens,
			cachedTokens: event.usage?.cachedTokens ?? message.cachedTokens,
			...(event.stopReason === 'max_tokens' ? { truncated: true } : {}),
		}));
	}

	if (event.type === 'text_delta') {
		if (!event.delta) return ensured.state;
		return updateAgentMessage(
			{ ...ensured.state, activeAgentId: ensured.message.id, activeRunId: messageRunId },
			ensured.message.id,
			(message) => ({
				...message,
				runId: messageRunId,
				state: 'answering',
				toolSelection: undefined,
				retry: undefined,
				content: message.content + event.delta,
				streamedChars: (message.streamedChars ?? 0) + event.delta.length,
				startedAtMs: message.startedAtMs ?? receivedAtMs,
			})
		);
	}

	const tools = applyAgentResponseEventToTools(
		ensured.message.tools,
		event,
		ensured.state.pendingTurnOutputTokens
	);
	const separated = (content: string): string => (content.trim() ? `${content.trimEnd()}\n\n` : content);
	if (!tools) {
		if (event.type !== 'tool_call_start') return ensured.state;
		return updateAgentMessage(ensured.state, ensured.message.id, (message) => ({ ...message, content: separated(message.content) }));
	}
	const loaded =
		event.type === 'tool_call_result' && mainCall(event.toolName, {}).name === 'skill'
			? (event.output as { activated?: unknown; id?: unknown; unloaded?: unknown; ids?: unknown } | null)
			: null;
	const activated = loaded?.activated === true && typeof loaded.id === 'string' ? loaded.id : undefined;
	const unloaded = loaded?.unloaded === true && Array.isArray(loaded.ids) ? (loaded.ids as unknown[]) : undefined;

	return updateAgentMessage(
		{ ...ensured.state, activeAgentId: ensured.message.id, activeRunId: messageRunId },
		ensured.message.id,
		(message) => ({
			...message,
			runId: messageRunId,
			state: 'using_tools',
			tools,
			retry: undefined,
			...(activated ? { skillIds: [...new Set([...(message.skillIds ?? []), activated])] } : {}),
			...(unloaded ? { skillIds: (message.skillIds ?? []).filter((id) => !unloaded.includes(id)) } : {}),
			contextUsage: event.type === 'tool_call_result' && message.contextUsage ? {
				...message.contextUsage,
				inputTokens: message.contextUsage.inputTokens + Math.min(2_048, Math.ceil(new TextEncoder().encode(event.outputText).length / 3)),
				estimated: true,
			} : message.contextUsage,
			pendingPermission:
				event.type === 'tool_call_result' &&
				message.pendingPermission?.toolCallId === event.toolCallId
					? undefined
					: message.pendingPermission,
			content: event.type === 'tool_call_start' ? separated(message.content) : message.content,
			streamedChars:
				event.type === 'tool_call_args_delta'
					? (message.streamedChars ?? 0) + event.jsonDelta.length
					: message.streamedChars,
			startedAtMs: message.startedAtMs ?? receivedAtMs,
		})
	);
}

function addToolResultToMessages(
	messages: readonly HomeChatMessage[],
	toolUseId: string | undefined,
	content: string | null | undefined,
	isError: boolean | undefined,
	status: AgentToolCallStatus | undefined
): HomeChatMessage[] {
	if (!toolUseId) return [...messages];
	const resolvedStatus: AgentToolCallStatus = status ?? (isError ? 'error' : 'ok');
	const hasError = resolvedStatus !== 'ok';
	const errorText =
		hasError && content
			? content
			: hasError
				? resolvedStatus === 'rejected'
					? i18next.t('chat.tool.callRejected', 'Tool call was rejected.')
					: i18next.t('chat.tool.callFailed', 'Tool call failed.')
				: undefined;

	for (let index = messages.length - 1; index >= 0; index--) {
		const message = messages[index];
		if (!isAgentMessage(message)) continue;
		if (!message.tools.some((tool) => tool.toolCallId === toolUseId)) continue;

		const nextMessage: AgentMessage = {
			...message,
			tools: updateAgentToolPart(message.tools, toolUseId, {
				state: hasError ? 'output-error' : 'output-available',
				output: content ?? '',
				outputText: content ?? '',
				errorText,
				status: resolvedStatus,
			}),
		};

		return messages.map((current, currentIndex) =>
			currentIndex === index ? nextMessage : current
		);
	}

	return [...messages];
}

export function historyToChatMessages(history: AgentHistoryMessage[]): HomeChatMessage[] {
	const out: HomeChatMessage[] = [];
	let userCreatedAtMs: number | undefined;
	history.forEach((message, index) => {
	if (message.role === 'tool') {
			const next = addToolResultToMessages(
				out,
				message.toolUseId,
				message.content,
				message.isError,
				message.status
			);
			out.splice(0, out.length, ...next);
			return;
		}

		if (message.role === 'summary') {
			const content = typeof message.content === 'string' ? message.content : '';
			if (content.length > 0) {
				out.push({ id: `summary-history-${index}`, role: 'summary', type: 'summary', content });
			}
			return;
		}

		if (message.role === 'user') {
			userCreatedAtMs = message.createdAtMs;
			const content = typeof message.content === 'string' ? message.content : '';
			const attachments = (message.contentBlocks ?? []).filter(
				(block): block is UserAttachment => block.type === 'attachment'
			);
			if (content.length > 0 || attachments.length > 0)
				out.push(
					{
						...createUserMessage(message.id ? `user-${message.id}` : `user-history-${index}`, content, attachments, message.followUp, message.createdAtMs),
						position: index,
						...(message.compaction ? { compaction: message.compaction } : {}),
					}
				);
			return;
		}

		if (message.role !== 'assistant') return;
		const content = typeof message.content === 'string' ? message.content : '';
		const tools = (message.contentBlocks ?? [])
			.map((block) => agentToolPartFromHistoryBlock(block, message.usage?.outputTokens))
			.filter((tool): tool is AgentToolPart => Boolean(tool));

		if (content.length === 0 && tools.length === 0) return;

		const last = out[out.length - 1];
		if (last && isAgentMessage(last) && last.runId === message.runId) {
			out[out.length - 1] = {
				...last,
				content:
					last.content.length > 0 && content.length > 0
						? `${last.content}\n\n${content}`
						: last.content + content,
				tools: [...last.tools, ...tools],
				model: message.model ?? last.model,
				skillIds: message.skillIds ?? last.skillIds,
				rating: message.rating ?? last.rating,
				truncated: message.truncated,
				completedAtMs: message.createdAtMs ?? last.completedAtMs,
				contextUsage: message.usage?.context,
				inputTokens: (last.inputTokens ?? 0) + (message.usage?.inputTokens ?? 0),
				outputTokens: (last.outputTokens ?? 0) + (message.usage?.outputTokens ?? 0),
				cachedTokens:
					message.usage?.cachedTokens === undefined
						? last.cachedTokens
						: (last.cachedTokens ?? 0) + message.usage.cachedTokens,
			};
			return;
		}

		out.push({
			id: `agent-${message.runId ? `${message.runId}-` : ''}history-${index}`,
			runId: message.runId,
			role: 'agent',
			type: 'agent',
			content,
			state: 'completed',
			tools,
			model: message.model,
			skillIds: message.skillIds,
			startedAtMs: userCreatedAtMs,
			completedAtMs: message.createdAtMs,
			contextUsage: message.usage?.context,
			inputTokens: message.usage?.inputTokens,
			outputTokens: message.usage?.outputTokens,
			cachedTokens: message.usage?.cachedTokens,
			rating: message.rating,
			truncated: message.truncated,
		});
	});
	return out.map((message) => {
		if (!isAgentMessage(message)) return message;
		return {
			...message,
			tools: settleRunningTools(
				message.tools.map((tool) =>
					tool.type === 'ask' && tool.state === 'input-available'
						? {
								...tool,
								state: 'output-error' as const,
								output: { status: 'interrupted', answers: [] },
								outputText: JSON.stringify({ status: 'interrupted', answers: [] }),
							}
						: tool
				),
				true
			),
		};
	});
}

export function agentChatReducer(state: AgentChatState, action: AgentChatAction): AgentChatState {
	switch (action.type) {
		case 'submit_user_message': {
			const agentMessage = createAgentMessage(
				action.agentMessageId,
				undefined,
				action.submittedAtMs
			);
			const last = state.messages.at(-1);
			return {
				messages: [
					...(last && isAgentMessage(last) && last.unsent ? state.messages.slice(0, -2) : state.messages),
					...(action.content || action.attachments?.length
						? [createUserMessage(action.userMessageId, action.content, action.attachments, false, action.submittedAtMs)]
						: []),
					agentMessage,
				],
				activeAgentId: agentMessage.id,
			};
		}
		case 'append_user_message':
			return {
				...state,
				messages: [...state.messages, createUserMessage(action.messageId, action.content)],
			};
		case 'update_user_message':
			return {
				...state,
				messages: state.messages.map((message) =>
					message.id === action.messageId && message.role === 'user'
						? { ...message, content: action.content }
						: message
				),
			};
		case 'resubmit_user_message': {
			const index = state.messages.findIndex(
				(message) => message.id === action.messageId && message.role === 'user'
			);
			if (index < 0) return state;
			const existing = state.messages[index];
			const agentMessage = createAgentMessage(
				action.agentMessageId,
				undefined,
				action.submittedAtMs
			);
			return {
				messages: [
					...state.messages.slice(0, index),
					createUserMessage(
						action.userMessageId ?? action.messageId,
						action.content,
						existing.role === 'user' ? existing.attachments : undefined,
						false,
						action.submittedAtMs
					),
					agentMessage,
				],
				activeAgentId: agentMessage.id,
			};
		}
		case 'start_voice_turn': {
			const previous = activeAgent(state);
			const messages = previous
				? state.messages.map((message) =>
						message.id === previous.id && isAgentMessage(message)
							? { ...message, state: 'completed' as const, completedAtMs: action.startedAtMs }
							: message
					)
				: state.messages;
			const userMessage = createUserMessage(action.userMessageId, action.content, [], false, action.startedAtMs);
			const agentMessage = createAgentMessage(
				action.agentMessageId,
				action.runId,
				action.startedAtMs
			);
			return {
				...state,
				messages: [...messages, userMessage, agentMessage],
				activeAgentId: agentMessage.id,
				activeRunId: action.runId,
			};
		}
		case 'apply_response_event':
			return applyResponseEvent(state, action.event, action.receivedAtMs, action.messageRunId);
		case 'complete_active': {
			if (action.runId && state.activeRunId !== action.runId) return state;
			const current = activeAgent(state);
			if (!current) {
				if (action.response.trim().length === 0) return state;
				const message: AgentMessage = {
					...createAgentMessage(`agent-completed-${Date.now()}`, undefined, action.completedAtMs),
					content: action.response,
					state: 'completed',
					completedAtMs: action.completedAtMs,
				};
				return { ...state, messages: [...state.messages, message] };
			}

			const nextState = updateAgentMessage(state, current.id, (message) => ({
				...message,
				content: message.content.trim().length > 0 ? message.content : action.response,
				state:
					message.state === 'error' || message.state === 'cancelled' ? message.state : 'completed',
				pendingPermission: undefined,
				pendingUserInput: undefined,
				tools: settleRunningTools(message.tools),
				startedAtMs: message.startedAtMs ?? action.completedAtMs,
				completedAtMs: action.completedAtMs ?? message.completedAtMs,
			}));
			return { ...nextState, activeAgentId: undefined, activeRunId: undefined };
		}
		case 'cancel_active': {
			const current = activeAgent(state);
			if (!current) return state;
			const nextState = updateAgentMessage(state, current.id, (message) => ({
				...message,
				state: 'cancelled',
				errorText: 'Cancelled.',
				pendingPermission: undefined,
				pendingUserInput: undefined,
				tools: settleRunningTools(
					message.pendingUserInput
						? updateAgentToolPart(message.tools, message.pendingUserInput.toolCallId, {
								type: message.tools.find((tool) => tool.toolCallId === message.pendingUserInput?.toolCallId)?.type ?? 'ask',
								state: 'output-error',
								output: { status: 'interrupted', answers: [] },
								outputText: JSON.stringify({ status: 'interrupted', answers: [] }),
							})
						: message.tools,
					true
				),
				startedAtMs: message.startedAtMs ?? action.completedAtMs,
				completedAtMs: action.completedAtMs ?? message.completedAtMs,
			}));
			return { ...nextState, activeAgentId: undefined, activeRunId: undefined };
		}
		case 'error_active': {
			const current = activeAgent(state);
			if (!current) {
				const message: AgentMessage = {
					...createAgentMessage(`agent-error-${Date.now()}`, undefined, action.completedAtMs),
					content: action.errorText,
					state: 'error',
					errorText: action.errorText,
					completedAtMs: action.completedAtMs,
				};
				return { ...state, messages: [...state.messages, message] };
			}

			const nextState = updateAgentMessage(state, current.id, (message) => ({
				...message,
				content: message.content || action.errorText,
				state: 'error',
				errorText: action.errorText,
				unsent: action.unsent && !message.runId,
				pendingPermission: undefined,
				pendingUserInput: undefined,
				tools: settleRunningTools(message.tools, true),
				startedAtMs: message.startedAtMs ?? action.completedAtMs,
				completedAtMs: action.completedAtMs ?? message.completedAtMs,
			}));
			return { ...nextState, activeAgentId: undefined, activeRunId: undefined };
		}
		case 'mark_unsent':
			return updateAgentMessage(state, action.messageId, (message) => ({ ...message, unsent: true }));
		case 'restore_history': {
			const restored = historyToChatMessages(action.history);
			return {
				messages: [welcomeMessage, ...(action.again ? carry(state.messages, restored, action.again.running) : restored)],
				activeAgentId: undefined,
				activeRunId: undefined,
			};
		}
		case 'reset':
			return initialAgentChatState;
	}
}
