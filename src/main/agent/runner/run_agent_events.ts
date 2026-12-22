import type { AgentResponseEvent } from '../../../shared/agent_types';
import type { RuntimeEvent } from '../types';
import { outputText } from './run_output_text';
import { normalizeStopReason } from './run_stop_reason';

export function runtimeEventToAgentEvents(
	event: RuntimeEvent,
	agentId: string,
	runId: string,
	streamingToolArgs: Map<string, string>
): AgentResponseEvent[] {
	if (event.type === 'history_compacted') return [{ ...event, agentId, runId }];
	if (event.type === 'run_started') {
		return [
			{
				type: 'run_started',
				sessionId: event.sessionId,
				skillIds: (event.skillActivations ?? []).map((skill) => skill.id),
				agentId,
				runId,
			},
			{ type: 'run_state', state: 'thinking', agentId, runId },
		];
	}
	if (event.type === 'run_error') {
		return [{ type: 'run_state', state: 'error', label: event.message, ...(event.keyProvider ? { keyProvider: event.keyProvider } : {}), agentId, runId }];
	}
	if (event.type === 'follow_up') {
		return [
			{ type: 'follow_up', id: event.id, text: event.text, agentId, runId },
			{ type: 'run_state', state: 'thinking', agentId, runId },
		];
	}
	if (event.type === 'model_call_start') {
		return [{ type: 'model_selected', model: event.model, effort: event.effort, agentId, runId }];
	}
	if (event.type === 'model_tool_call_start') {
		streamingToolArgs.set(event.id, event.name);
		return [
			{
				type: 'tool_call_start',
				iteration: 0,
				toolCallId: event.id,
				toolName: event.name,
				name: event.name,
				serviceKind: 'tool',
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'model_tool_call_args_delta') {
		const name = streamingToolArgs.get(event.id);
		if (name === undefined) return [];
		return [
			{
				type: 'tool_call_args_delta',
				iteration: 0,
				toolCallId: event.id,
				toolName: name,
				jsonDelta: event.jsonDelta,
				argsText: '',
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'run_budget_warning') return [{ ...event, agentId, runId }];
	if (event.type === 'model_retry') return [{ ...event, agentId, runId }];
	if (event.type === 'context_usage') return [{ ...event, agentId, runId }];
	if (event.type === 'model_call_end') {
		return [{ type: 'model_usage', usage: event.usage, agentId, runId }];
	}
	if (event.type === 'capability_resolution_start') {
		return [{ type: 'capability_resolution_start', agentId, runId }];
	}
	if (event.type === 'capability_resolution_result') {
		return [
			{
				type: 'capability_resolution_result',
				tools: event.tools.map((tool) => tool.id),
				services: event.tools.map((tool) => ({
					name: tool.name,
					displayName: tool.name,
					serviceKind: 'tool' as const,
				})),
				skills: [],
				directAnswer: false,
				decision: { mode: 'use_tools', reason: 'Tools selected for this run.' },
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'model_call_delta') {
		return [{ type: 'text_delta', delta: event.delta, agentId, runId }];
	}
	if (event.type === 'tool_call_start') {
		return [
			{
				type: 'tool_call_start',
				iteration: 0,
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				name: event.toolName,
				serviceKind: 'tool',
				agentId,
				runId,
			},
			{
				type: 'tool_call_input',
				iteration: 0,
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				input: event.input,
				argsText: outputText(event.input),
				name: event.toolName,
				serviceKind: 'tool',
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'tool_permission_request') {
		return [
			{
				type: 'tool_permission_request',
				approvalId: event.approvalId,
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				input: event.input,
				mode: 'ask',
				targets: event.targets,
				reason: event.reason,
				persistable: event.persistable,
				timed: event.timed,
				allowOnce: event.allowOnce,
				expiresAt: event.expiresAt,
				inputFingerprint: event.inputFingerprint,
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'user_input_request') {
		return [
			{
				...event,
				type: 'user_input_request',
				agentId,
				runId,
			},
			{ type: 'run_state', state: 'awaiting_input', agentId, runId },
		];
	}
	if (event.type === 'user_input_result') {
		return [
			{ ...event, type: 'user_input_result', agentId, runId },
			{ type: 'run_state', state: 'thinking', agentId, runId },
		];
	}
	if (event.type === 'tool_call_end') {
		const status = event.isError ? 'error' : 'ok';
		return [
			{
				type: 'tool_call_result',
				iteration: 0,
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				input: event.input,
				output: event.output,
				outputText: outputText(event.output),
				status,
				durationMs: event.durationMs,
				...(event.sent ? { sent: event.sent } : {}),
				...(event.grant ? { grant: event.grant } : {}),
				errorText: event.isError ? outputText(event.output) : undefined,
				name: event.toolName,
				serviceKind: 'tool',
				agentId,
				runId,
			},
		];
	}
	if (event.type === 'run_finished') {
		const stopReason = normalizeStopReason(event.result.stopReason);
		return [
			{
				type: 'run_finished',
				stopReason,
				outputChars: event.result.text.length,
				usage: event.result.usage,
				agentId,
				runId,
			},
		];
	}
	return [];
}
