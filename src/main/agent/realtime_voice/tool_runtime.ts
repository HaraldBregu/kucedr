import type { RealtimeVoiceEvent, RealtimeVoiceToolEvent } from '../../../shared/realtime_voice';
import { createRunContext } from '../context';
import type { KeyedMutex } from '../mutex';
import { formatToolOutput } from '../runner/run_common';
import { runToolCall } from '../runner/run_tool_call';
import { untrusted } from '../runner/untrusted';
import type { Tool, ToolCall } from '../types';
import type {
	RealtimeVoiceAdapterEvent,
	RealtimeVoiceConnection,
} from '../../models/adapters/realtime_voice';
import {
	awaitsToolPermission,
	rejectPendingToolPermissions,
	settleSpokenPermission,
} from '../permissions';
import { parseToolArgs } from '../../shared/parse_tool_args';
import type { RealtimeVoiceConversation } from './conversation';
import { voiceBrowsing } from './browsing';
import { CONFIRM_TOOL_ID } from './confirm';
import { MAX_TOOL_CALLS, MAX_TOOL_OUTPUT_BYTES } from '../runner/run_tool_limits';

const MAX_WEB_TOOL_CALLS = 8;
const WEB_TOOLS = new Set(['search_web', 'fetch_web_page', 'use_web_browser']);

type ToolAdapterEvent = Extract<
	RealtimeVoiceAdapterEvent,
	{ type: 'tool_call_start' | 'tool_call_args_delta' | 'tool_call' }
>;

type RealtimeVoiceToolPayload = RealtimeVoiceToolEvent extends infer Event
	? Event extends RealtimeVoiceToolEvent
		? Omit<Event, 'sessionId' | 'agentId' | 'runId'>
		: never
	: never;

export interface RealtimeVoiceToolRuntimeDependencies {
	sessionId: string;
	chatSessionId?: string;
	windowId: number;
	tools: Tool[];
	signal: AbortSignal;
	resources: KeyedMutex;
	conversation: Pick<RealtimeVoiceConversation, 'addToolCall' | 'addToolResult'>;
	connection(): RealtimeVoiceConnection | undefined;
	emit(event: RealtimeVoiceEvent): void;
	onThinking(): void;
	onError(error: unknown): void;
}

export class RealtimeVoiceToolRuntime {
	private readonly responses = new Map<
		string,
		{ controller: AbortController; signal: AbortSignal; runId: string }
	>();
	private readonly fileAccess = createRunContext().fileAccess;
	private readonly names = new Map<string, string>();
	private readonly arguments = new Map<string, string>();
	private readonly pending = new Set<string>();
	private readonly completed = new Set<string>();
	private readonly silent = new Set<string>();
	private readonly awaiting = new Map<string, { runId: string; heard: boolean; spoken: boolean }>();
	private readonly controllers = new Map<string, AbortController>();
	private tail = Promise.resolve();
	private calls = 0;
	private outputBytes = 0;
	private webCalls = 0;

	constructor(private readonly dependencies: RealtimeVoiceToolRuntimeDependencies) {}

	observe(responseId: string): boolean {
		if (!this.responses.has(responseId)) {
			const controller = new AbortController();
			this.responses.set(responseId, {
				controller,
				signal: AbortSignal.any([this.dependencies.signal, controller.signal]),
				runId: `${this.dependencies.sessionId}:${responseId}`,
			});
		}
		return !this.responses.get(responseId)!.signal.aborted;
	}

	interrupt(): void {
		const waiting = new Set([...this.awaiting.values()].map((entry) => entry.runId));
		for (const response of this.responses.values()) {
			if (waiting.has(response.runId)) continue;
			response.controller.abort(new DOMException('Voice response interrupted.', 'AbortError'));
			rejectPendingToolPermissions(response.runId);
		}
	}

	heard(): void {
		this.webCalls = 0;
		for (const entry of this.awaiting.values()) entry.heard = true;
	}

	cancel(callId: string): void {
		const controller = this.controllers.get(callId) ?? new AbortController();
		this.controllers.set(callId, controller);
		controller.abort(new DOMException('Voice tool call cancelled.', 'AbortError'));
	}

	handle(event: ToolAdapterEvent): void {
		this.observe(event.responseId);
		const response = this.responses.get(event.responseId)!;
		if (response.signal.aborted && event.type !== 'tool_call') return;
		if (event.type === 'tool_call_start') {
			if (this.names.has(event.callId) || this.silent.has(event.callId)) return;
			if (event.name === CONFIRM_TOOL_ID) {
				this.silent.add(event.callId);
				return;
			}
			this.names.set(event.callId, event.name);
			this.arguments.set(event.callId, '');
			this.emit(
				{
					type: 'tool_call_start',
					iteration: 0,
					toolCallId: event.callId,
					toolName: event.name,
					name: event.name,
					serviceKind: 'tool',
				},
				response.runId
			);
			return;
		}
		if (event.type === 'tool_call_args_delta') {
			if (this.silent.has(event.callId)) return;
			const name = this.names.get(event.callId) ?? 'tool';
			const argsText = `${this.arguments.get(event.callId) ?? ''}${event.delta}`;
			this.arguments.set(event.callId, argsText);
			this.emit(
				{
					type: 'tool_call_args_delta',
					iteration: 0,
					toolCallId: event.callId,
					toolName: name,
					jsonDelta: event.delta,
					argsText,
				},
				response.runId
			);
			return;
		}
		if (this.pending.has(event.callId) || this.completed.has(event.callId)) return;
		if (event.name === CONFIRM_TOOL_ID) {
			this.completed.add(event.callId);
			void this.confirm(event).catch(this.dependencies.onError);
			return;
		}
		if (!this.controllers.has(event.callId))
			this.controllers.set(event.callId, new AbortController());
		this.pending.add(event.callId);
		this.tail = this.tail.then(() => this.run(event)).catch(this.dependencies.onError);
	}

	private async run(event: Extract<ToolAdapterEvent, { type: 'tool_call' }>): Promise<void> {
		const parent = this.responses.get(event.responseId)!;
		const controller = this.controllers.get(event.callId)!;
		const abort = () => controller.abort(parent.signal.reason);
		if (parent.signal.aborted) abort();
		else parent.signal.addEventListener('abort', abort, { once: true });
		const response = { ...parent, signal: controller.signal };
		try {
			const tool = this.dependencies.tools.find((candidate) => candidate.id === event.name);
			const args = parseToolArgs(event.arguments);
			if (!this.names.has(event.callId)) {
				this.names.set(event.callId, event.name);
				this.emit(
					{
						type: 'tool_call_start',
						iteration: 0,
						toolCallId: event.callId,
						toolName: event.name,
						name: event.name,
						serviceKind: 'tool',
					},
					response.runId
				);
			}
			this.emit(
				{
					type: 'tool_call_input',
					iteration: 0,
					toolCallId: event.callId,
					toolName: event.name,
					input: args,
					argsText: event.arguments,
					name: event.name,
					serviceKind: 'tool',
				},
				response.runId
			);
			if (!response.signal.aborted) this.dependencies.onThinking();
			const persistedToolCall: ToolCall = { id: event.callId, name: event.name, args };
			this.dependencies.conversation.addToolCall(persistedToolCall);

			const budgetError = response.signal.aborted
				? 'Error: voice response interrupted before this action completed.'
				: this.consumeBudget(event.name);
			if (budgetError) {
				await this.finish(persistedToolCall, args, budgetError, true, 0, response);
				return;
			}

			const toolCall: ToolCall = {
				...persistedToolCall,
				...(event.masked !== undefined ? { masked: parseToolArgs(event.masked) } : {}),
			};
			if (event.name === 'use_web_browser') voiceBrowsing.emit('use');
			for await (const runtimeEvent of runToolCall(
				tool,
				toolCall,
				response.signal,
				this.fileAccess,
				{
					runId: response.runId,
					windowId: this.dependencies.windowId,
					toolProfile: 'voice',
					...(this.dependencies.chatSessionId
						? {
								scope: {
									ownerId: `interactive:${this.dependencies.chatSessionId}`,
									source: 'interactive' as const,
									sessionId: this.dependencies.chatSessionId,
									runId: response.runId,
								},
							}
						: {}),
				},
				this.dependencies.resources
			)) {
				if (runtimeEvent.type === 'tool_permission_request') {
					this.emit(runtimeEvent, response.runId);
					this.awaiting.set(runtimeEvent.approvalId, {
						runId: response.runId,
						heard: false,
						spoken: runtimeEvent.spoken === true,
					});
					void this.dependencies
						.connection()
						?.say?.(this.question(runtimeEvent))
						.catch(this.dependencies.onError);
				}
				if (runtimeEvent.type === 'tool_call_end') {
					if (runtimeEvent.sent) persistedToolCall.sent = runtimeEvent.sent;
					await this.finish(
						persistedToolCall,
						runtimeEvent.input,
						runtimeEvent.output,
						runtimeEvent.isError === true,
						runtimeEvent.durationMs,
						response
					);
				}
			}
		} catch (error) {
			if (!response.signal.aborted) throw error;
			if (this.completed.has(event.callId)) return;
			const call: ToolCall = {
				id: event.callId,
				name: event.name,
				args: parseToolArgs(event.arguments),
			};
			await this.finish(
				call,
				call.args,
				'Error: voice response interrupted; the action may have started.',
				true,
				0,
				response
			);
		} finally {
			parent.signal.removeEventListener('abort', abort);
			this.controllers.delete(event.callId);
			for (const [id, entry] of this.awaiting)
				if (entry.runId === response.runId) this.awaiting.delete(id);
			this.pending.delete(event.callId);
			this.arguments.delete(event.callId);
		}
	}

	private question(request: {
		approvalId: string;
		toolName: string;
		targets: string[];
		spoken?: boolean;
	}): string {
		const target = request.targets[0]?.slice(0, 120);
		const waiting = `[System notice, not from the user] The action "${request.toolName}"${target ? ` on ${target}` : ''} is waiting for the user's approval (id ${request.approvalId}).`;
		return request.spoken
			? `${waiting} Ask the user aloud, in one short plain sentence, whether to go ahead. Once they clearly answer yes or no, call ${CONFIRM_TOOL_ID} with this id. Never answer for them.`
			: `${waiting} A spoken answer cannot settle it. Tell the user aloud, in one short plain sentence, what is waiting and that they must press a button on the approval card in Kucedr. If they answer by voice, tell them again to press the button. Do not start the action again.`;
	}

	private async confirm(event: Extract<ToolAdapterEvent, { type: 'tool_call' }>): Promise<void> {
		const args = parseToolArgs(event.arguments);
		const id = typeof args.approvalId === 'string' ? args.approvalId : '';
		const approve = args.approve === true;
		const entry = this.awaiting.get(id);
		let output: string;
		if (![...this.awaiting.keys()].some(awaitsToolPermission))
			output = 'Error: no approval is waiting. It may have been answered on its card already.';
		else if (!entry || !awaitsToolPermission(id))
			output =
				'Error: no approval with that id is waiting for a spoken answer. If the user is answering an approval card, tell them to press a button on it.';
		else if (!entry.spoken)
			output =
				'Error: a spoken answer cannot settle this approval. It is still waiting: tell the user to press a button on the approval card in Kucedr.';
		else if (approve && !entry.heard)
			output = 'Error: the user has not answered yet. Ask them aloud first.';
		else if (
			!settleSpokenPermission(id, this.dependencies.sessionId, approve ? 'approve' : 'reject')
		)
			output = 'Error: that approval is no longer waiting.';
		else output = approve ? 'The user approved.' : 'The user declined.';
		await this.dependencies.connection()?.addToolResult(event.callId, output);
	}

	private consumeBudget(name: string): string | undefined {
		if (this.outputBytes > MAX_TOOL_OUTPUT_BYTES)
			return 'Error: realtime voice tool-output budget exhausted.';
		this.calls += 1;
		if (this.calls > MAX_TOOL_CALLS) return 'Error: realtime voice tool-call budget exhausted.';
		if (WEB_TOOLS.has(name)) {
			this.webCalls += 1;
			if (this.webCalls > MAX_WEB_TOOL_CALLS) return 'Error: web tool-call budget exhausted.';
		}
		return undefined;
	}

	private async finish(
		toolCall: ToolCall,
		input: Record<string, unknown>,
		output: unknown,
		isError: boolean,
		durationMs: number,
		response: { signal: AbortSignal; runId: string }
	): Promise<void> {
		const outputText = formatToolOutput(output);
		this.outputBytes += Buffer.byteLength(outputText, 'utf8');
		const exhausted = this.outputBytes > MAX_TOOL_OUTPUT_BYTES;
		const finalOutput = exhausted
			? 'Error: realtime voice tool-output budget exhausted.'
			: outputText;
		const finalError = isError || exhausted;
		const modelOutput = untrusted(
			this.dependencies.tools.find((tool) => tool.id === toolCall.name),
			finalOutput,
			input.action
		);
		toolCall.args = input;
		toolCall.result = {
			content: modelOutput,
			...(finalError ? { isError: true } : {}),
		};
		this.dependencies.conversation.addToolResult(toolCall);
		this.completed.add(toolCall.id);
		this.emit(
			{
				type: 'tool_call_result',
				iteration: 0,
				toolCallId: toolCall.id,
				toolName: toolCall.name,
				input,
				output: finalOutput,
				outputText: finalOutput,
				status: finalError ? 'error' : 'ok',
				durationMs,
				...(toolCall.sent ? { sent: toolCall.sent } : {}),
				...(finalError ? { errorText: finalOutput } : {}),
				name: toolCall.name,
				serviceKind: 'tool',
			},
			response.runId
		);
		if (!response.signal.aborted) {
			await this.dependencies.connection()?.addToolResult(toolCall.id, modelOutput);
		}
	}

	private emit(event: RealtimeVoiceToolPayload, runId: string): void {
		this.dependencies.emit({
			...event,
			sessionId: this.dependencies.sessionId,
			agentId: 'main',
			runId,
		} as RealtimeVoiceEvent);
	}
}
