import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { KeyedLimiter } from '../../limiter';
import { stream, type StreamOptions } from '../../runner/run_stream';
import { TOOL_SEARCH_ID } from '../../../../shared/agent_tools';
import { createSessionState } from '../../session';
import type { Config, RuntimeEvent, RuntimeInput, SessionResult, Tool } from '../../types';
import type { AgentRunType } from '../../../../shared/agent_types';
import type { AgentToolProfileId } from '../../../../shared/agent_tools';
import { PLACEHOLDERS } from '../../system/placeholders';
import { tool } from '../tool';
import { editTool } from './edit';
import { mainCall } from '../../../../shared/main_call';

export interface ChildRuntime extends Pick<
	StreamOptions,
	'resources' | 'providerLimiter' | 'subagentLimiter' | 'alive' | 'budget' | 'modelOptions' | 'coding' | 'parts'
> {
	type: AgentRunType;
	providerId?: string;
	model?: string;
	effort?: RuntimeInput['effort'];
	promptCapabilities?: RuntimeInput['promptCapabilities'];
	scope?: RuntimeInput['scope'];
	toolProfile?: AgentToolProfileId;
	trace?: (event: RuntimeEvent) => void;
}

export interface ChildOutcome {
	status: 'completed' | 'cancelled' | 'failed' | 'exhausted';
	text: string;
	stopReason?: string;
	usage?: SessionResult['usage'];
	error?: string;
	result?: {
		sessionId: string;
		model: string;
		subtype: SessionResult['subtype'];
		toolCalls: number;
		toolNames: string[];
	};
	sent?: string[];
}

const CHILD_SUMMARY_MAX_CHARS = 12_000;

export async function runChild(
	config: Config,
	tools: Tool[],
	task: string,
	instructions: string,
	signal: AbortSignal,
	runtime: ChildRuntime
): Promise<ChildOutcome> {
	const runId = randomUUID();
	const baseInput = {
		runId,
		task: 'subagent',
		message: task,
		agentId: 'subagent',
		contextMode: 'minimal' as const,
		...(runtime.toolProfile ? { toolProfile: runtime.toolProfile } : {}),
		toolsAllow: [...tools.map((candidate) => candidate.id), TOOL_SEARCH_ID],
		...(runtime.providerId ? { providerId: runtime.providerId } : {}),
		...(runtime.model ? { model: runtime.model } : {}),
		...(runtime.effort ? { effort: runtime.effort } : {}),
		...(runtime.promptCapabilities ? { promptCapabilities: runtime.promptCapabilities } : {}),
		...(runtime.scope ? { scope: runtime.scope } : {}),
	};
	const input: RuntimeInput =
		runtime.type === 'background'
			? { ...baseInput, type: 'background' }
			: { ...baseInput, type: 'default' };
	const session = createSessionState();
	session.id = runId;
	session.category = 'subagent';
	session.messages = [{ role: 'user', content: task }];

	let text = '';
	let result: SessionResult | undefined;
	let error: string | undefined;
	const kinds = new Set<string>();
	const { type: _type, trace, ...streamOptions } = runtime;
	const events = stream(config, session, input, signal, {
		tools,
		instructions,
		progressiveDiscovery: true,
		...streamOptions,
	});
	try {
		for await (const event of events) {
			runtime.alive?.();
			if (event.type === 'model_call_start' || event.type === 'model_call_end') trace?.(event);
			if (event.type === 'tool_call_end') for (const kind of event.sent ?? []) kinds.add(kind);
			if (event.type === 'assistant_message') text = event.content;
			if (event.type === 'run_error') error = event.message;
			if (event.type === 'run_finished') result = event.result;
		}
	} catch (cause) {
		error = cause instanceof Error ? cause.message : String(cause);
	}
	text = result?.text || text;
	if (text.length > CHILD_SUMMARY_MAX_CHARS) text = `${text.slice(0, CHILD_SUMMARY_MAX_CHARS)}\n[cut at ${CHILD_SUMMARY_MAX_CHARS} characters]`;
	const marks = kinds.size ? { sent: [...kinds] } : {};
	const outcome = result
		? {
				sessionId: result.sessionId,
				model: result.model,
				subtype: result.subtype,
				toolCalls: result.toolCalls.length,
				toolNames: [...new Set(result.toolCalls.map((call) => call.name))],
			}
		: undefined;
	if (result?.subtype === 'error_max_turns') {
		return {
			status: 'failed',
			text: text || 'Subagent stopped: reached max iterations without a final answer.',
			stopReason: result.stopReason,
			usage: result.usage,
			result: outcome,
			...marks,
		};
	}
	if (signal.aborted || result?.stopReason === 'cancelled' || result?.stopReason === 'timeout') {
		return {
			status: 'cancelled',
			text,
			stopReason: result?.stopReason,
			usage: result?.usage,
			result: outcome,
			...marks,
		};
	}
	if (error)
		return {
			status: 'failed',
			text,
			stopReason: result?.stopReason,
			usage: result?.usage,
			error,
			result: outcome,
			...marks,
		};
	if (result?.stopReason === 'budget_exhausted') {
		return {
			status: 'exhausted',
			text,
			stopReason: result.stopReason,
			usage: result.usage,
			result: outcome,
			...marks,
		};
	}
	return {
		status: 'completed',
		text,
		stopReason: result?.stopReason,
		usage: result?.usage,
		result: outcome,
		...marks,
	};
}

const subagentInstructions = `You are a subagent spawned by the main agent to complete one specific task.

Rules:
- Stay focused: do the assigned task, nothing else. No side quests, no proactive actions.
- You are NOT the main agent: no user conversation, and no external messages unless the task explicitly asks for them.
- Some tools may be missing or denied because they require user permission. Report the limitation; do not reach the same place or result another way, such as with bash.${PLACEHOLDERS}

When you finish, your final response is reported back to the main agent. Include what you accomplished or found and any details the main agent needs. Keep it concise but informative.`;

const parallelInstructions = `${subagentInstructions}

You run in parallel with sibling subagents, so your tools are read-only. Do not attempt file changes, commands, schedules, persistence, or external actions.`;

const fallbackPool = new KeyedLimiter(3);
const PARENT_ONLY_TOOL_IDS = new Set(['subagent', 'bot', 'caller', 'setup', 'terminal', 'ask', 'skill', 'workspace']);

export function subagentTool(config: Config, tools: () => Tool[], runtime: ChildRuntime): Tool {
	return tool({
		id: 'subagent',
		category: 'core',
		name: 'Subagent',
		description:
			'Delegate independent work to one to three subagents, each in its own context, and get back a summary from each. Use it only for separate work that takes many steps or produces large intermediate output, never to resolve a follow-up reference. One subagent gets your tools except spawning subagents; two or three run concurrently with read-only tools; none can use tools that need user approval. A subagent sees nothing of this chat or earlier tool results, so give each a clear objective, every needed detail and the expected output. Results come back in input order, and one failed subagent does not cancel the others.',
		readOnly: true,
		timeoutMs: 60 * 60_000,
		inputSchema: z.object({
			tasks: z
				.array(
					z.object({
						id: z.string().trim().min(1).describe('Stable, unique task id'),
						task: z.string().trim().min(1).describe('The task for the subagent to complete'),
					})
				)
				.superRefine((tasks, context) => {
					const ids = new Set<string>();
					for (const task of tasks) {
						if (ids.has(task.id))
							context.addIssue({ code: 'custom', message: 'Subagent task ids must be unique.' });
						ids.add(task.id);
					}
				})
				.min(1)
				.max(3),
		}),
		execute: async ({ tasks }, signal) => {
			const parentSignal = signal ?? new AbortController().signal;
			const parallel = tasks.length > 1;
			const childTools = tools()
				.filter(
					(candidate) => {
						// A bot's one-function tools count as the tool they come from; the edit history stays the parent's.
						const main = mainCall(candidate.id, {});
						return (
							!PARENT_ONLY_TOOL_IDS.has(main.name) &&
							!(main.name === 'edit' && ['undo', 'redo'].includes(String(main.input.action))) &&
							(!parallel || candidate.readOnly === true)
						);
					}
				)
				.map((candidate) =>
					candidate.id === 'edit' ? editTool() : candidate
				);
			const pool = runtime.subagentLimiter ?? fallbackPool;
			const settled = await Promise.allSettled(
				tasks.map(async ({ task }) => {
					const lease = await pool.acquire('subagents', parentSignal);
					try {
						return await runChild(
							config,
							childTools,
							task,
							parallel ? parallelInstructions : subagentInstructions,
							parentSignal,
							runtime
						);
					} finally {
						lease.release();
					}
				})
			);
			const results = settled.map((result, index) =>
				result.status === 'fulfilled'
					? { id: tasks[index].id, ...result.value }
					: {
							id: tasks[index].id,
							status: 'failed' as const,
							text: '',
							error: result.reason instanceof Error ? result.reason.message : String(result.reason),
						}
			);
			return parallel ? results : results[0];
		},
	});
}
