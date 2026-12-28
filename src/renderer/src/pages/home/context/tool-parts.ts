import i18next from 'i18next';
import type { ToolPart } from '@/components/prompt-kit/tool';
import { mainCall } from '@shared/main_call';
import { TOOL_SEARCH_ID } from '@shared/agent_tools';
import type {
	AgentHistoryContentBlock,
	AgentResponseEvent,
	AgentToolCallStatus,
} from '@/lib/compat';

export type AgentToolPart = ToolPart & {
	toolCallId: string;
	status?: AgentToolCallStatus;
	outputTokens?: number;
	sent?: readonly string[];
	grant?: 'timed' | 'standing';
};

type AgentToolPartPatch = Omit<Partial<AgentToolPart>, 'toolCallId'>;

function createAgentToolPart(toolCallId: string, patch: AgentToolPartPatch): AgentToolPart {
	return {
		toolCallId,
		type: patch.type ?? 'tool',
		state: patch.state ?? 'input-streaming',
		iteration: patch.iteration,
		input: patch.input,
		inputText: patch.inputText,
		output: patch.output,
		outputText: patch.outputText,
		durationMs: patch.durationMs,
		errorText: patch.errorText,
		status: patch.status,
		outputTokens: patch.outputTokens,
		sent: patch.sent,
		grant: patch.grant,
		progress: patch.progress,
	};
}

export function updateAgentToolPart(
	tools: readonly AgentToolPart[],
	toolCallId: string,
	patch: AgentToolPartPatch
): AgentToolPart[] {
	const index = tools.findIndex((tool) => tool.toolCallId === toolCallId);
	if (index === -1) {
		return [...tools, createAgentToolPart(toolCallId, patch)];
	}

	return tools.map((tool, currentIndex) =>
		currentIndex === index ? { ...tool, ...patch, toolCallId } : tool
	);
}

// A bot's one-function tool is shown as the main tool call it stands for, so it gets that call's labels, cards and media.
export function applyAgentResponseEventToTools(
	tools: readonly AgentToolPart[],
	event: AgentResponseEvent,
	outputTokens?: number
): AgentToolPart[] | undefined {
	switch (event.type) {
		case 'capability_resolution_start':
		case 'capability_resolution_result':
		case 'run_state':
		case 'run_started':
		case 'reasoning_summary':
		case 'text_delta':
		case 'user_input_request':
		case 'user_input_result':
			return undefined;
		case 'tool_call_start':
			if (event.toolName === TOOL_SEARCH_ID) return undefined;
			return updateAgentToolPart(tools, event.toolCallId, {
				type: mainCall(event.toolName, {}).name,
				state: 'input-streaming',
				iteration: event.iteration,
				inputText: '',
				outputTokens,
			});
		case 'tool_call_args_delta':
			if (event.toolName === TOOL_SEARCH_ID) return undefined;
			return updateAgentToolPart(tools, event.toolCallId, {
				type: mainCall(event.toolName, {}).name,
				displayName: event.displayName,
				serviceKind: event.serviceKind,
				serviceId: event.serviceId,
				state: 'input-streaming',
				iteration: event.iteration,
				inputText:
					(tools.find((tool) => tool.toolCallId === event.toolCallId)?.inputText ?? '') +
					event.jsonDelta,
			});
		case 'tool_call_input':
			if (event.toolName === TOOL_SEARCH_ID) return undefined;
			return updateAgentToolPart(tools, event.toolCallId, {
				type: mainCall(event.toolName, {}).name,
				displayName: event.displayName,
				serviceKind: event.serviceKind,
				serviceId: event.serviceId,
				state: 'input-available',
				iteration: event.iteration,
				input: mainCall(event.toolName, event.input).input,
				inputText: event.argsText,
			});
		case 'tool_call_result': {
			if (event.toolName === TOOL_SEARCH_ID) return undefined;
			const isError = event.status !== 'ok';
			const errorText =
				event.errorText ?? (isError ? event.outputText || i18next.t('chat.tool.callFailed', 'Tool call failed.') : undefined);

			return updateAgentToolPart(tools, event.toolCallId, {
				type: mainCall(event.toolName, {}).name,
				state: isError ? 'output-error' : 'output-available',
				iteration: event.iteration,
				input: mainCall(event.toolName, event.input).input,
				output: event.output,
				outputText: event.outputText,
				durationMs: event.durationMs,
				errorText,
				status: event.status,
				sent: event.sent,
				grant: event.grant,
			});
		}
		case 'subagent_progress': {
			const part = tools.find((tool) => tool.toolCallId === event.toolCallId);
			if (!part) return undefined;
			const { status, toolCalls, tool } = event;
			return updateAgentToolPart(tools, event.toolCallId, {
				progress: { ...part.progress, [event.taskId]: { status, toolCalls, ...(tool ? { tool } : {}) } },
			});
		}
		default:
			return undefined;
	}
}

export function agentToolPartFromHistoryBlock(
	block: AgentHistoryContentBlock,
	outputTokens?: number
): AgentToolPart | undefined {
	if (block.type !== 'tool_use') return undefined;

	return {
		toolCallId: block.toolUseId,
		type: mainCall(block.toolName, {}).name,
		state: 'input-available',
		input: mainCall(block.toolName, block.toolArgs).input,
		durationMs: block.durationMs,
		outputTokens,
		sent: block.sent,
	};
}
