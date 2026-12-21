import type { AgentRunInsights } from '../../../shared/agent_types';
import { metric } from './metric';
import { totals } from './totals';
import { usageEvent } from './usage';

interface TraceEvent {
	type: string;
	purpose?: unknown;
	model?: unknown;
	toolName?: unknown;
	toolCallId?: unknown;
	usage?: Partial<Record<'inputTokens' | 'outputTokens' | 'cachedTokens' | 'costPriceDate', unknown>>;
	numTurns?: unknown;
	durationMs?: unknown;
	firstTokenLatencyMs?: unknown;
}

export interface TimedRunEvent {
	time: number;
	event: TraceEvent;
}

export function summarizeRun(events: TimedRunEvent[], terminal: TraceEvent): AgentRunInsights {
	const origin = events[0].time;
	const result: AgentRunInsights = { steps: [] };
	const tools = new Map<string, AgentRunInsights['steps'][number]>();
	const calls: TraceEvent[] = [];
	const extra: TraceEvent[] = [];
	let modelStep: AgentRunInsights['steps'][number] | undefined;

	for (const { time, event } of events) {
		const offsetMs = Math.max(0, time - origin);
		if (event.type === 'model_call_start' || event.type === 'model_call_end') {
			if (event.purpose === 'compaction' || event.purpose === 'subagent' || event.purpose === 'memory' || event.purpose === 'media') {
				if (event.type === 'model_call_start') continue;
				const duration = metric(event.durationMs);
				extra.push(event);
				result.steps.push({
					kind: 'model',
					purpose: event.purpose,
					name: typeof event.model === 'string' ? event.model : '',
					offsetMs: Math.max(0, offsetMs - (duration ?? 0)),
					...(duration === undefined ? {} : { durationMs: duration }),
				});
				continue;
			}
			const hasStart = modelStep !== undefined;
			if (event.type === 'model_call_start' || !modelStep) {
				const model = event.model ?? events[0].event.model;
				modelStep = { kind: 'model', name: typeof model === 'string' ? model : '', offsetMs };
				result.steps.push(modelStep);
			}
			if (event.type === 'model_call_end') {
				calls.push(event);
				const duration = metric(event.durationMs);
				if (duration !== undefined) {
					modelStep.durationMs = duration;
					modelStep.offsetMs = Math.max(0, offsetMs - duration);
				}
				const latency = metric(event.firstTokenLatencyMs);
				if (calls.length === 1 && latency !== undefined && (hasStart || duration !== undefined))
					result.firstTokenMs = (modelStep.offsetMs ?? 0) + latency;
				modelStep = undefined;
			}
		} else if (event.type === 'tool_call_start' || event.type === 'tool_call_end') {
			const id = typeof event.toolCallId === 'string' ? event.toolCallId : undefined;
			let step = id ? tools.get(id) : undefined;
			const hasStart = step !== undefined;
			if (event.type === 'tool_call_start' || !step) {
				step = { kind: 'tool', name: typeof event.toolName === 'string' ? event.toolName : '', offsetMs };
				result.steps.push(step);
				if (id) tools.set(id, step);
			}
			if (event.type === 'tool_call_end') {
				const duration = metric(event.durationMs);
				if (duration !== undefined) {
					step.durationMs = duration;
					if (!hasStart) step.offsetMs = Math.max(0, offsetMs - duration);
				} else if (hasStart && step.offsetMs !== undefined) {
					step.durationMs = Math.max(0, offsetMs - step.offsetMs);
				}
				if (id) tools.delete(id);
			}
		}
	}

	result.turns = metric(terminal.numTurns) ?? (calls.length || undefined);
	const all = [...calls, ...extra];
	const spent = all.map((call) => usageEvent(call, { sessionId: '', ts: '' }));
	const total = calls.length === result.turns ? totals(spent, 'message')[0] : undefined;
	result.costPrecision = total?.precision ?? 'unknown';
	if (total?.costMicros !== undefined && total.unknownCalls === 0) {
		result.costUsd = total.costMicros / 1_000_000;
		spent.forEach((call, index) => {
			const date = call.price?.date ?? all[index].usage?.costPriceDate;
			if (typeof date === 'string' && date > (result.costPriceDate ?? '')) result.costPriceDate = date;
		});
	}
	for (const key of ['inputTokens', 'outputTokens', 'cachedTokens'] as const) {
		const total = metric(terminal.usage?.[key]);
		if (total !== undefined) result[key] = total;
		else if (calls.length && calls.length === result.turns) {
			const values = calls.map((call) => metric(call.usage?.[key]));
			if (values.every((value) => value !== undefined)) result[key] = values.reduce((sum, value) => sum + value, 0);
		}
		if (result[key] !== undefined)
			for (const call of extra) result[key] += metric(call.usage?.[key]) ?? 0;
	}
	if (extra.length) result.turns = (result.turns ?? 0) + extra.length;
	return result;
}
