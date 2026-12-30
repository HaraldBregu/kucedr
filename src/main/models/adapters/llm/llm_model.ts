import { modelEfforts } from '../../../../shared/effort';
import { resolveModelEffort } from '../../../../shared/resolve_effort';
import type { ModelCache, ModelMetadata } from '../../../../shared/model_types';
import type Anthropic from '@anthropic-ai/sdk';
import { breakpoint } from './breakpoint';
import { content } from './content';
import { findModel, loadProviders } from '../../../models';
import { normalizeProviderId } from '../../../../shared/provider_types';
import { keepRecentImages } from './recent';
import { mask } from '../../../mask/mask';
import { restore } from '../../../mask/restore';
import { merge } from './merge';
import { metadata } from './metadata';
import { getKeepLess } from '../../../settings_store';
import { anthropicClient } from '../../../shared/anthropic_client';
import { openaiClient } from '../../../shared/openai_client';
import { local } from './local';
import { providerName } from './name';
import { options as requestOptions } from './options';
import { price } from './price';
import { rates } from './rates';
import { tokens } from './tokens';
import { torn } from './torn';
import { url } from './url';
import type OpenAI from 'openai';
import type {
	FunctionTool,
	ResponseCreateParamsStreaming,
	ResponseFunctionToolCall,
	ResponseInput,
	ResponseStreamEvent,
} from 'openai/resources/responses/responses';
import { headers } from './headers';
import { cacheKey } from './key';
import { instructions } from './instructions';
import type { LlmEvent, LlmRequest, LlmResponse } from './llm_types';
import type {
	LlmAdapter,
	LlmProviderEvent,
	LlmProviderSpec,
	LlmStreamRequest,
	LlmUsage,
} from './llm_types';
import { LlmContextOverflowError, LlmProviderAuthError } from './llm_types';
import { chat as completeChat } from './chat';
import { cut } from './cut';
import { dsml } from './dsml';
import { ended } from './ended';
import { first } from './first';
import { messages as completeMessages } from './messages';
import { responses as completeResponses } from './responses';
import {
	llmBuildChatMessages,
	llmBuildMessages,
	llmBuildResponseInput,
	llmHasFunctionCall,
	llmIsRecord,
	llmParseToolArgs,
	llmThinkingEffort,
	llmToTranscriptEntry,
} from './llm_shared';
import { phrase } from '../../../phrase';
import { DEFAULT_MODEL_OUTPUT_TOKENS } from '../../../agent/runner/run_model_output_limit';

const FIRST_TOKEN_TIMEOUT_MS = 20_000;
const UPLOAD_BYTES_PER_MS = 100;

type LlmModelFactory = (provider: LlmProviderSpec) => LlmAdapter;

interface LlmClientFactoryInput {
	apiKey: string;
	baseURL?: string;
	/** EU Login sessions replace the Bearer header with Genesis's session cookie. */
	defaultHeaders?: Record<string, string | null>;
}

export interface LlmModelOptions {
	provider?: LlmProviderSpec;
	providerModelFactory?: LlmModelFactory;
	chatClientFactory?: (opts: LlmClientFactoryInput) => OpenAI;
	messagesClientFactory?: (opts: LlmClientFactoryInput) => Anthropic;
	reasoningEffortEnabled?: boolean;
	reasoningContentEnabled?: boolean;
	thinkingModeEnabled?: boolean;
}

interface ResponseToolCallState {
	id: string;
	name: string;
	argsStr: string;
	emittedStart: boolean;
	emittedEnd: boolean;
}

interface ChatToolCallState {
	id: string;
	name: string;
	argsStr: string;
	emittedStart: boolean;
}

export class LlmModel implements LlmAdapter {
	private readonly provider?: LlmProviderSpec;
	private readonly providerModelFactory?: LlmModelFactory;
	private readonly chatClientFactory?: (opts: LlmClientFactoryInput) => OpenAI;
	private readonly messagesClientFactory?: (opts: LlmClientFactoryInput) => Anthropic;
	private readonly reasoningEffortEnabled: boolean;
	private readonly reasoningContentEnabled: boolean;
	private readonly thinkingModeEnabled: boolean;

	constructor(options: LlmModelOptions = {}) {
		this.provider = options.provider;
		this.providerModelFactory = options.providerModelFactory;
		this.chatClientFactory = options.chatClientFactory;
		this.messagesClientFactory = options.messagesClientFactory;
		this.reasoningEffortEnabled = options.reasoningEffortEnabled ?? false;
		this.reasoningContentEnabled = options.reasoningContentEnabled ?? false;
		this.thinkingModeEnabled = options.thinkingModeEnabled ?? false;
	}

	async generate(request: LlmRequest): Promise<LlmResponse> {
		let content = '';
		const toolCalls = new Map<string, { name: string; argsText: string }>();
		let stopReason: string | undefined;
		let usage: LlmResponse['usage'];

		for await (const event of this.stream(request)) {
			if (event.type === 'model_call_delta') {
				content += event.delta;
			}
			if (event.type === 'model_tool_call_start') {
				toolCalls.set(event.id, { name: event.name, argsText: '' });
			}
			if (event.type === 'model_tool_call_args_delta') {
				const toolCall = toolCalls.get(event.id);
				if (toolCall) toolCall.argsText += event.jsonDelta;
			}
			if (event.type === 'model_call_end') {
				stopReason = event.stopReason;
				usage = event.usage;
			}
		}

		return {
			content,
			toolCalls: [...toolCalls].map(([id, toolCall]) => ({
				id,
				name: toolCall.name,
				args: llmParseToolArgs(toolCall.argsText),
			})),
			model: request.model,
			stopReason,
			usage,
		};
	}

	stream(request: LlmRequest): AsyncIterable<LlmEvent>;
	stream(request: LlmStreamRequest): AsyncIterable<LlmProviderEvent>;
	async *stream(
		request: LlmRequest | LlmStreamRequest
	): AsyncIterable<LlmEvent | LlmProviderEvent> {
		if (isLlmRequest(request)) {
			yield* this.streamAgent(request);
			return;
		}

		yield* this.streamProvider(request);
	}

	private async *streamAgent(request: LlmRequest): AsyncIterable<LlmEvent> {
		const system = [
			request.systemPrompt,
			...request.messages
				.filter((message) => message.role === 'system')
				.map((message) => message.content),
		]
			.filter(Boolean)
			.join('\n\n');
		const messages = request.messages.filter((message) => message.role !== 'system');

		yield { type: 'model_call_start', model: request.model, effort: request.effort };

		const masked = mask({
			model: request.model,
			effort: request.effort,
			options: request.options,
			...(request.sessionId ? { sessionId: request.sessionId } : {}),
			system,
			messages: keepRecentImages(messages.flatMap(llmToTranscriptEntry)),
			tools: (request.tools ?? []).map((tool) => ({
				name: tool.id,
				description: tool.description ?? '',
				schema: tool.schema ?? { type: 'object', properties: {}, additionalProperties: true },
				...(tool.inputExamples?.length ? { inputExamples: tool.inputExamples } : {}),
				...(tool.deferred ? { deferred: true } : {}),
			})),
			maxTokens: request.maxTokens,
			signal: request.signal,
			streaming: request.streaming,
		});
		const text = restore(masked.values);
		const args = new Map<string, ReturnType<typeof restore>>();
		const sent = new Map<string, string>();
		const startedAt = performance.now();
		let firstTokenAt: number | undefined;

		for await (const event of this.createProviderModel(request.provider).stream(masked.request)) {
			if (event.type === 'text_delta' || event.type === 'tool_call_start')
				firstTokenAt ??= performance.now();
			if (event.type === 'text_delta') {
				const delta = text.push(event.text);
				if (delta) yield { type: 'model_call_delta', delta };
			}
			if (event.type === 'reasoning_item' && event.provider && event.item) {
				yield { type: 'model_provider_item', provider: event.provider, item: event.item };
			}
			if (event.type === 'tool_call_start') {
				const delta = text.flush();
				if (delta) yield { type: 'model_call_delta', delta };
				args.set(event.id, restore(masked.values, true));
				yield { type: 'model_tool_call_start', id: event.id, name: event.name };
			}
			if (event.type === 'tool_call_args_delta') {
				sent.set(event.id, (sent.get(event.id) ?? '') + event.jsonDelta);
				const jsonDelta = args.get(event.id)?.push(event.jsonDelta) ?? event.jsonDelta;
				if (jsonDelta) yield { type: 'model_tool_call_args_delta', id: event.id, jsonDelta };
			}
			if (event.type === 'tool_call_end') {
				const jsonDelta = args.get(event.id)?.flush();
				if (jsonDelta) yield { type: 'model_tool_call_args_delta', id: event.id, jsonDelta };
				yield { type: 'model_tool_call_end', id: event.id, masked: sent.get(event.id) ?? '' };
			}
			if (event.type === 'message_end') {
				const endedAt = performance.now();
				const delta = text.flush();
				if (delta) yield { type: 'model_call_delta', delta };
				const cost = rates(request.provider.id, request.model);
				yield {
					type: 'model_call_end',
					model: request.model,
					stopReason: event.stopReason,
					usage: price(
						event.usage,
						cost.pricing,
						local(request.provider.id, request.model),
						new Date(),
						cost.source
					),
					durationMs: Math.round(endedAt - startedAt),
					...(firstTokenAt !== undefined
						? { firstTokenLatencyMs: Math.round(firstTokenAt - startedAt) }
						: {}),
				};
			}
		}
	}

	private createProviderModel(provider: LlmProviderSpec): LlmAdapter {
		if (this.providerModelFactory) return this.providerModelFactory(provider);
		return new LlmModel({
			provider,
			chatClientFactory: this.chatClientFactory,
			messagesClientFactory: this.messagesClientFactory,
			reasoningEffortEnabled: this.reasoningEffortEnabled,
			reasoningContentEnabled: this.reasoningContentEnabled,
			thinkingModeEnabled: this.thinkingModeEnabled,
		});
	}

	private async *streamProvider(req: LlmStreamRequest): AsyncIterable<LlmProviderEvent> {
		const provider = this.provider;
		if (!provider) throw new Error('LlmModel requires a provider for LLM streaming.');

		const id = provider.id.toLowerCase();
		const model = metadata(id, req.model);
		const cache = model?.cache;
		const options: Record<string, unknown> = { ...model?.requestDefaults, ...req.options };
		if (Array.isArray(model?.unsupportedOptions))
			for (const key of model.unsupportedOptions) if (typeof key === 'string') delete options[key];
		if (cache?.sessionKey && req.sessionId && options[cache.sessionKey] === undefined)
			options[cache.sessionKey] = cacheKey(id, req.sessionId);
		req = { ...req, options };
		if (model?.clampEffort) {
			req = { ...req, effort: resolveModelEffort(req.effort, modelEfforts(model)) };
		}
		req = { ...req, options: requestOptions(model?.effort, req) };
		if (llmIsRecord(model?.keepLess) && getKeepLess())
			req = { ...req, options: merge(req.options ?? {}, model.keepLess) };
		const protocol =
			model?.protocol ??
			(loadProviders().some((entry) => entry.id === normalizeProviderId(id))
				? undefined
				: 'chat-completions');
		const streams: Readonly<Record<string, () => AsyncIterable<LlmProviderEvent>>> = {
			messages: () => this.streamMessages(provider, req, cache),
			responses: () => this.streamResponses(provider, req, cache),
			'chat-completions': () => this.streamChat(provider, req, model),
		};
		const stream = protocol && Object.hasOwn(streams, protocol) ? streams[protocol] : undefined;
		if (!stream) {
			const known = findModel(id, 'llm', req.model);
			throw new Error(
				known
					? phrase('noProtocolNamed', { name: known.name, name2: providerName(provider) })
					: phrase('modelRetired', { model: req.model, provider: providerName(provider) })
			);
		}
		yield* ended(model?.dsml ? dsml(stream()) : stream(), req.signal);
	}

	private async *streamResponses(
		provider: LlmProviderSpec,
		req: LlmStreamRequest,
		cache: ModelCache | undefined
	): AsyncIterable<LlmProviderEvent> {
		const client = this.createChatClient(provider, req.model);
		if (req.streaming === false) {
			try {
				yield* completeResponses(client, req, providerName(provider), cache);
			} catch (error) {
				this.throwProviderError(error, req.model);
			}
			return;
		}
		const tools: FunctionTool[] = req.tools.map((tool) => ({
			type: 'function',
			name: tool.name,
			description: tool.description,
			parameters: tool.schema as Record<string, unknown>,
			strict: false,
		}));
		const responseOptions = req.options as Partial<ResponseCreateParamsStreaming> | undefined;

		const params: ResponseCreateParamsStreaming = {
			...responseOptions,
			model: req.model,
			...instructions(
				req.system,
				(req.inputItems as ResponseInput | undefined) ?? llmBuildResponseInput(req.messages),
				cache?.breakpoints?.includes('system') && !req.previousResponseId
			),
			previous_response_id: req.previousResponseId,
			tools: tools.length > 0 ? tools : undefined,
			max_output_tokens: req.maxTokens,
			include: ['reasoning.encrypted_content'],
			store: false,
			stream: true,
		};

		yield { type: 'message_start' };

		const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
		let stopReason: string | undefined;
		const callsByOutputIndex = new Map<number, ResponseToolCallState>();

		const emitToolStart = function* (state: ResponseToolCallState): Iterable<LlmProviderEvent> {
			if (state.emittedStart) return;
			if (!state.id || !state.name) return;
			state.emittedStart = true;
			yield { type: 'tool_call_start', id: state.id, name: state.name };
		};

		const emitToolEnd = function* (state: ResponseToolCallState): Iterable<LlmProviderEvent> {
			if (state.emittedEnd || !state.emittedStart) return;
			state.emittedEnd = true;
			yield { type: 'tool_call_end', id: state.id };
		};

		const stateFor = (
			outputIndex: number,
			fallbackId: string,
			fallbackName = '',
			preferId = false
		): ResponseToolCallState => {
			let state = callsByOutputIndex.get(outputIndex);
			if (!state) {
				state = {
					id: fallbackId,
					name: fallbackName,
					argsStr: '',
					emittedStart: false,
					emittedEnd: false,
				};
				callsByOutputIndex.set(outputIndex, state);
			}
			if (fallbackId && (preferId || !state.id)) state.id = fallbackId;
			if (fallbackName) state.name = fallbackName;
			return state;
		};

		try {
			const options = this.callOptions(provider, req);
			const until = options.timeout && Date.now() + options.timeout;
			const stream = await client.responses.create(params, options);
			for await (const event of first(stream, until)) {
				for (const providerEvent of this.adaptResponseEvent(
					event,
					usage,
					providerName(provider),
					cache,
					stateFor,
					emitToolStart,
					emitToolEnd,
					(stop) => {
						stopReason = stop;
					}
				)) {
					yield providerEvent;
				}
			}
		} catch (err) {
			this.throwProviderError(err, req.model);
		}

		for (const state of callsByOutputIndex.values()) {
			for (const providerEvent of emitToolEnd(state)) yield providerEvent;
		}

		yield { type: 'message_end', stopReason, usage };
	}

	private *adaptResponseEvent(
		event: ResponseStreamEvent,
		usage: LlmUsage,
		name: string,
		cache: ModelCache | undefined,
		stateFor: (
			outputIndex: number,
			fallbackId: string,
			fallbackName?: string,
			preferId?: boolean
		) => ResponseToolCallState,
		emitToolStart: (state: ResponseToolCallState) => Iterable<LlmProviderEvent>,
		emitToolEnd: (state: ResponseToolCallState) => Iterable<LlmProviderEvent>,
		setStopReason: (stopReason: string) => void
	): Iterable<LlmProviderEvent> {
		switch (event.type) {
			case 'response.created':
				yield { type: 'response_created', id: event.response.id };
				break;
			case 'response.output_item.added': {
				if (event.item.type !== 'function_call') break;
				const item = event.item as ResponseFunctionToolCall;
				const state = stateFor(event.output_index, item.call_id, item.name, true);
				for (const providerEvent of emitToolStart(state)) yield providerEvent;
				break;
			}
			case 'response.function_call_arguments.delta': {
				const state = stateFor(event.output_index, event.item_id);
				for (const providerEvent of emitToolStart(state)) yield providerEvent;
				state.argsStr += event.delta;
				if (state.id) {
					yield {
						type: 'tool_call_args_delta',
						id: state.id,
						jsonDelta: event.delta,
					};
				}
				break;
			}
			case 'response.function_call_arguments.done': {
				const state = stateFor(event.output_index, event.item_id);
				for (const providerEvent of emitToolStart(state)) yield providerEvent;
				if (!state.argsStr && event.arguments) {
					state.argsStr = event.arguments;
					yield {
						type: 'tool_call_args_delta',
						id: state.id,
						jsonDelta: event.arguments,
					};
				}
				for (const providerEvent of emitToolEnd(state)) yield providerEvent;
				break;
			}
			case 'response.output_item.done': {
				if (event.item.type === 'reasoning') {
					yield { type: 'reasoning_item', provider: 'openai', item: event.item };
					break;
				}
				if (event.item.type === 'mcp_approval_request') {
					yield {
						type: 'mcp_approval_request',
						id: event.item.id,
						serverLabel: event.item.server_label,
						name: event.item.name,
						arguments: event.item.arguments,
						item: event.item,
					};
					setStopReason('end_turn');
					break;
				}
				if (event.item.type === 'mcp_list_tools') {
					yield {
						type: 'mcp_list_tools',
						serverLabel: event.item.server_label,
						item: event.item,
						tools: event.item.tools.map((tool) => ({
							name: tool.name,
							description: tool.description ?? undefined,
							inputSchema: llmIsRecord(tool.input_schema) ? tool.input_schema : undefined,
						})),
					};
					break;
				}
				if (event.item.type === 'mcp_call') {
					yield {
						type: 'mcp_call',
						id: event.item.id,
						serverLabel: event.item.server_label,
						name: event.item.name,
						arguments: event.item.arguments,
						output: event.item.output ?? undefined,
						error: event.item.error ?? undefined,
						status: event.item.status,
						item: event.item,
					};
					break;
				}
				if (event.item.type !== 'function_call') break;
				const item = event.item as ResponseFunctionToolCall;
				const state = stateFor(event.output_index, item.call_id, item.name, true);
				for (const providerEvent of emitToolStart(state)) yield providerEvent;
				if (!state.argsStr && item.arguments) {
					state.argsStr = item.arguments;
					yield {
						type: 'tool_call_args_delta',
						id: state.id,
						jsonDelta: item.arguments,
					};
				}
				for (const providerEvent of emitToolEnd(state)) yield providerEvent;
				break;
			}
			case 'response.output_text.delta':
			case 'response.refusal.delta':
				yield { type: 'text_delta', text: event.delta };
				break;
			case 'response.mcp_call_arguments.delta':
			case 'response.mcp_call_arguments.done':
			case 'response.mcp_call.completed':
			case 'response.mcp_call.failed':
			case 'response.mcp_call.in_progress':
			case 'response.mcp_list_tools.completed':
			case 'response.mcp_list_tools.failed':
			case 'response.mcp_list_tools.in_progress':
				break;
			case 'response.completed':
				usage.inputTokens = event.response.usage?.input_tokens ?? usage.inputTokens;
				usage.outputTokens = event.response.usage?.output_tokens ?? usage.outputTokens;
				usage.cachedTokens = event.response.usage?.input_tokens_details?.cached_tokens;
				usage.cacheWriteTokens = (
					event.response.usage?.input_tokens_details as { cache_write_tokens?: number } | undefined
				)?.cache_write_tokens;
				Object.assign(usage, tokens(usage, event.response, cache));
				setStopReason(llmHasFunctionCall(event.response.output) ? 'tool_calls' : 'end_turn');
				break;
			case 'response.incomplete':
				usage.inputTokens = event.response.usage?.input_tokens ?? usage.inputTokens;
				usage.outputTokens = event.response.usage?.output_tokens ?? usage.outputTokens;
				usage.cachedTokens = event.response.usage?.input_tokens_details?.cached_tokens;
				usage.cacheWriteTokens = (
					event.response.usage?.input_tokens_details as { cache_write_tokens?: number } | undefined
				)?.cache_write_tokens;
				Object.assign(usage, tokens(usage, event.response, cache));
				setStopReason(
					event.response.incomplete_details?.reason === 'max_output_tokens'
						? 'max_tokens'
						: 'incomplete'
				);
				break;
			case 'response.failed':
				throw Object.assign(
					new Error(event.response.error?.message ?? phrase('responseFailed', { name })),
					{ code: event.response.error?.code }
				);
			case 'error':
				throw Object.assign(new Error(event.message), { code: event.code });
		}
	}

	private async *streamMessages(
		provider: LlmProviderSpec,
		req: LlmStreamRequest,
		cache: ModelCache | undefined
	): AsyncIterable<LlmProviderEvent> {
		const client = this.createMessagesClient(provider, req.model);
		if (req.streaming === false) {
			try {
				yield* completeMessages(client, req, cache);
			} catch (error) {
				this.throwProviderError(error, req.model);
			}
			return;
		}
		const tools: Anthropic.Messages.Tool[] = req.tools.map((t) => ({
			name: t.name,
			description: t.description,
			input_schema: t.schema as Anthropic.Messages.Tool.InputSchema,
			...(t.inputExamples?.length ? { input_examples: [...t.inputExamples] } : {}),
			...(t.deferred ? { defer_loading: true } : {}),
		}));

		yield { type: 'message_start' };

		const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
		let stopReason: string | undefined;
		const blockIndexToToolUseId = new Map<number, string>();
		const thinkingBlocks = new Map<
			number,
			Anthropic.Messages.ThinkingBlock | Anthropic.Messages.RedactedThinkingBlock
		>();

		try {
			const options = this.callOptions(provider, req);
			const stream = client.messages.stream(
				{
					cache_control: { type: 'ephemeral' },
					...req.options,
					model: req.model,
					system: breakpoint(req.system, cache?.breakpoints?.includes('system')),
					max_tokens: req.maxTokens ?? DEFAULT_MODEL_OUTPUT_TOKENS,
					tools: tools.length > 0 ? tools : undefined,
					messages: llmBuildMessages(
						req.messages,
						new Set(req.tools.filter((t) => t.deferred).map((t) => t.name))
					),
				},
				options
			);
			const until = options.timeout && Date.now() + options.timeout;

			for await (const rawEvent of first(stream, until)) {
				if (!rawEvent || typeof rawEvent !== 'object') continue;
				const event = rawEvent as Anthropic.Messages.RawMessageStreamEvent;
				if (event.type === 'content_block_start') {
					if (
						event.content_block.type === 'thinking' ||
						event.content_block.type === 'redacted_thinking'
					)
						thinkingBlocks.set(event.index, { ...event.content_block });
					if (event.content_block.type === 'tool_use') {
						blockIndexToToolUseId.set(event.index, event.content_block.id);
						yield {
							type: 'tool_call_start',
							id: event.content_block.id,
							name: event.content_block.name,
						};
					}
				} else if (event.type === 'content_block_delta') {
					const delta = event.delta;
					const thinking = thinkingBlocks.get(event.index);
					if (thinking?.type === 'thinking') {
						if (delta.type === 'thinking_delta') thinking.thinking += delta.thinking;
						if (delta.type === 'signature_delta') thinking.signature += delta.signature;
					}
					if (delta.type === 'text_delta') {
						yield { type: 'text_delta', text: delta.text };
					} else if (delta.type === 'input_json_delta') {
						const id = blockIndexToToolUseId.get(event.index) ?? '';
						yield { type: 'tool_call_args_delta', id, jsonDelta: delta.partial_json };
					}
				} else if (event.type === 'content_block_stop') {
					const thinking = thinkingBlocks.get(event.index);
					if (thinking) yield { type: 'reasoning_item', provider: 'anthropic', item: thinking };
					const id = blockIndexToToolUseId.get(event.index);
					if (id) yield { type: 'tool_call_end', id };
				} else if (event.type === 'message_delta') {
					if (event.delta.stop_reason) stopReason = event.delta.stop_reason;
					if (event.usage) usage.outputTokens = event.usage.output_tokens ?? usage.outputTokens;
				} else if (event.type === 'message_stop') {
					stopReason ??= 'end_turn';
				} else if (event.type === 'message_start') {
					if (event.message.usage) {
						usage.inputTokens =
							(event.message.usage.input_tokens ?? 0) +
							(event.message.usage.cache_creation_input_tokens ?? 0) +
							(event.message.usage.cache_read_input_tokens ?? 0);
						usage.outputTokens = event.message.usage.output_tokens ?? usage.outputTokens;
						usage.cachedTokens = event.message.usage.cache_read_input_tokens ?? 0;
						usage.cacheWriteTokens = event.message.usage.cache_creation_input_tokens ?? 0;
						Object.assign(usage, tokens(usage, event.message, cache));
					}
				}
			}
			await stream.done();
		} catch (err) {
			if (!req.signal?.aborted) this.throwProviderError(err, req.model);
		}

		yield { type: 'message_end', stopReason, usage };
	}

	private async *streamChat(
		provider: LlmProviderSpec,
		req: LlmStreamRequest,
		model: ModelMetadata | undefined
	): AsyncIterable<LlmProviderEvent> {
		const client = this.createChatClient(provider, req.model);
		const reasoningContentEnabled =
			this.reasoningContentEnabled || model?.reasoningContent === 'roundtrip';
		const sessionId = req.sessionId && cacheKey(provider.id, req.sessionId);
		if (req.streaming === false) {
			try {
				yield* completeChat(client, { ...req, sessionId }, {
					reasoningContentEnabled,
					reasoningEffortEnabled: this.reasoningEffortEnabled,
					thinkingModeEnabled: this.thinkingModeEnabled,
					model,
				});
			} catch (error) {
				this.throwProviderError(error, req.model);
			}
			return;
		}
		const tools: OpenAI.ChatCompletionTool[] = req.tools.map((t) => ({
			type: 'function' as const,
			function: {
				name: t.name,
				description: t.description,
				parameters: t.schema as Record<string, unknown>,
			},
		}));

		yield { type: 'message_start' };

		const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
		let stopReason: string | undefined;
		const pending = new Map<number, ChatToolCallState>();

		try {
			const params: Record<string, unknown> = {
				...req.options,
				model: req.model,
				messages: llmBuildChatMessages(req.system, req.messages, {
					includeReasoningContent: reasoningContentEnabled,
					model,
					modelId: req.model,
					cacheSystem: model?.cache?.breakpoints?.includes('system'),
				}),
				tools: tools.length > 0 ? tools : undefined,
				tool_choice: tools.length > 0 ? (req.options?.tool_choice ?? 'auto') : undefined,
				...(model?.outputTokensField === 'max_completion_tokens'
					? {
							max_tokens: undefined,
							max_completion_tokens: req.maxTokens ?? req.options?.max_completion_tokens,
						}
					: { max_tokens: req.maxTokens }),
				stream: true,
				...(model?.unsupportedOptions?.includes('stream_options')
					? {}
					: {
							stream_options: {
								include_usage: true,
								...(llmIsRecord(req.options?.stream_options) ? req.options.stream_options : {}),
							},
						}),
			};
			if (this.thinkingModeEnabled) {
				params.thinking = { type: req.effort === 'none' ? 'disabled' : 'enabled' };
			}
			if (this.reasoningEffortEnabled) {
				const reasoningEffort = llmThinkingEffort(req.effort);
				if (reasoningEffort) params.reasoning_effort = reasoningEffort;
			}
			const stream = await client.chat.completions.create(
				params as unknown as OpenAI.Chat.ChatCompletionCreateParamsStreaming,
				{
					...this.callOptions(provider, req),
					headers: headers(model?.cache, sessionId),
				}
			);

			for await (const chunk of stream) {
				if (chunk.usage) {
					usage.inputTokens = chunk.usage.prompt_tokens ?? usage.inputTokens;
					usage.outputTokens = chunk.usage.completion_tokens ?? usage.outputTokens;
					usage.cachedTokens =
						chunk.usage.prompt_tokens_details?.cached_tokens ??
						(chunk.usage as { prompt_cache_hit_tokens?: number }).prompt_cache_hit_tokens;
					Object.assign(usage, tokens(usage, chunk, model?.cache, model?.costUsdPath, model?.gateway));
				}

				const choice = chunk.choices?.[0];
				if (!choice) {
					// The usage chunk comes after the whole reply.
					if (chunk.usage) stopReason ??= 'end_turn';
					continue;
				}

				const delta = choice.delta;

				const reasoningContent = (delta as { reasoning_content?: unknown }).reasoning_content;
				if (
					reasoningContentEnabled &&
					typeof reasoningContent === 'string' &&
					reasoningContent.length > 0
				) {
					yield { type: 'reasoning_item', provider: 'deepseek', item: reasoningContent };
				}

				const text = content(delta.content);
				if (text) yield { type: 'text_delta', text };

				if (delta.tool_calls) {
					for (const tc of delta.tool_calls) {
						const index =
							tc.index ??
							(tc.id
								? ([...pending].find(([, call]) => call.id === tc.id)?.[0] ?? pending.size)
								: pending.size - 1);
						let state = pending.get(index);
						if (!state) {
							state = {
								id: tc.id ?? '',
								name: tc.function?.name ?? '',
								argsStr: '',
								emittedStart: false,
							};
							pending.set(index, state);
						}
						if (tc.id) state.id = tc.id;
						if (tc.function?.name) state.name = tc.function.name;
						if (!state.emittedStart && state.id && state.name) {
							state.emittedStart = true;
							yield { type: 'tool_call_start', id: state.id, name: state.name };
						}
						const extra = (tc as { extra_content?: unknown }).extra_content;
						if (extra)
							yield {
								type: 'reasoning_item',
								provider: 'google',
								item: { id: state.id, model: req.model, extra_content: extra },
							};
						if (tc.function?.arguments) {
							state.argsStr += tc.function.arguments;
							yield {
								type: 'tool_call_args_delta',
								id: state.id,
								jsonDelta: tc.function.arguments,
							};
						}
					}
				}

				if (choice.finish_reason) {
					stopReason =
						choice.finish_reason === 'tool_calls'
							? 'tool_calls'
							: choice.finish_reason === 'length'
								? 'max_tokens'
								: 'end_turn';
				}
			}
		} catch (err) {
			this.throwProviderError(err, req.model);
		}

		for (const state of pending.values()) {
			if (state.emittedStart) yield { type: 'tool_call_end', id: state.id };
		}

		yield { type: 'message_end', stopReason, usage };
	}

	private createChatClient(provider: LlmProviderSpec, modelId: string): OpenAI {
		if (!provider.apiKey && provider.authentication !== 'none')
			throw new LlmProviderAuthError(phrase('apiKeyMissing', { provider: providerName(provider) }), provider.id);
		const factory =
			this.chatClientFactory ??
			((c) =>
				openaiClient({
					apiKey: c.apiKey,
					baseURL: c.baseURL,
					defaultHeaders: c.defaultHeaders,
					maxRetries: 0,
				}));
		return factory({
			apiKey: provider.apiKey || 'unused',
			baseURL: url(provider, modelId),
			...(provider.authentication === 'eulogin' && {
				defaultHeaders: { Authorization: null, Cookie: `session_id=${provider.apiKey}` },
			}),
		});
	}

	private createMessagesClient(provider: LlmProviderSpec, modelId: string): Anthropic {
		if (!provider.apiKey)
			throw new LlmProviderAuthError(phrase('apiKeyMissing', { provider: providerName(provider) }), provider.id);
		const factory =
			this.messagesClientFactory ??
			((c) => anthropicClient({ apiKey: c.apiKey, baseURL: c.baseURL, maxRetries: 0 }));
		return factory({ apiKey: provider.apiKey, baseURL: url(provider, modelId) });
	}

	private callOptions(
		provider: LlmProviderSpec,
		req: LlmStreamRequest
	): { signal?: AbortSignal; timeout?: number } {
		return {
			signal: req.signal,
			...(provider.authentication === 'none'
				? {}
				: {
						timeout:
							FIRST_TOKEN_TIMEOUT_MS +
							Math.ceil(JSON.stringify(req.messages).length / UPLOAD_BYTES_PER_MS),
					}),
		};
	}

	private throwProviderError(err: unknown, model: string): never {
		if (torn(err)) throw cut();
		const status = (err as { status?: number }).status ?? 0;
		const msg = (err as Error).message ?? String(err);
		if (status === 401 || status === 403) throw new LlmProviderAuthError(msg, this.provider?.id);
		if (
			status !== 429 &&
			status < 500 &&
			!/rate.?limit/i.test(msg) &&
			/context|too long|max.*tokens|exceed/i.test(msg)
		) {
			throw new LlmContextOverflowError(msg);
		}
		if ((status === 400 || status === 404) && msg.includes(model))
			throw new Error(phrase('chooseAnotherModel', { value: msg.replace(/\.?$/, '.') }));
		throw err;
	}
}

function isLlmRequest(request: LlmRequest | LlmStreamRequest): request is LlmRequest {
	return 'provider' in request;
}
