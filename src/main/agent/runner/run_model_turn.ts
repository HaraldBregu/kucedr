import { LlmContextOverflowError, LlmModel } from '../../models/adapters/llm';
import type { LlmEvent, LlmRequest } from '../../models/adapters/llm';
import { parseToolArgs } from '../../shared/parse_tool_args';
import type { ResolvedProvider } from '../../../shared/provider_types';
import type { Message, MessageContentBlock, RuntimeEvent, RuntimeInput, Tool } from '../types';
import type { ModelTurn } from './run_loop_types';
import { setTimeout as wait } from 'node:timers/promises';
import { isTransientModelError } from './run_is_transient_model_error';
import { DEFAULT_MODEL_OUTPUT_TOKENS, modelOutputLimit } from './run_model_output_limit';
import { modelInputLimit, MODEL_CONTEXT_SAFETY_TOKENS } from './run_model_input_limit';
import { fitModelContext } from './run_model_context_budget';
import type { KeyedLimiter } from '../limiter';
import type { ChatRunBudget } from '../execution/chat_budget';
import { ModelCallBusy, type ExecutionBudget } from '../execution/budget';
import { retryAfterMs } from './run_retry_after';
import { resolveContextWindow } from '../../models/context';
import { liveModelLimits } from '../../models/live';
import { findModel } from '../../models';
import { estimate } from '../../models/adapters/llm/estimate';
import { local } from '../../models/adapters/llm/local';
import { rates } from '../../models/adapters/llm/rates';
import { price } from '../../models/adapters/llm/price';
import { prefixHashes } from './run_prefix_hashes';
import { mergeProviderItems } from '../session/session_merge_provider_items';
import { runPluginHooks } from '../../plugins';
import { phrase } from '../../phrase';

export interface ModelTurnStream {
	stream(request: LlmRequest): AsyncIterable<LlmEvent>;
}

const llmModel = new LlmModel();

export async function* runModelTurn(
	input: RuntimeInput,
	provider: ResolvedProvider,
	modelId: string,
	systemPrompt: string | undefined,
	messages: Message[],
	tools: Tool[],
	signal: AbortSignal,
	modelOptions: Record<string, unknown> = {},
	llm: ModelTurnStream = llmModel,
	protectedSystemPrompt = '',
	contextMessages: Message[] = [],
	streaming = true,
	providerLimiter?: KeyedLimiter,
	onContextAccepted?: (systemPrompt: string | undefined) => void,
	budget?: ExecutionBudget,
	compactHistory?: () => Promise<
		{ summary: string; userIndex: number; messages: Message[] } | undefined
	>,
	chatBudget?: ChatRunBudget,
	alive?: () => void
): AsyncGenerator<RuntimeEvent, ModelTurn> {
	const maxRetries = 2;
	const free = local(provider.id, modelId);
	const contextWindow = await resolveContextWindow(provider, modelId);
	const outputLimit = modelOutputLimit(
		provider.id,
		modelId,
		modelOptions,
		findModel(provider.id, 'llm', modelId)
			? undefined
			: (await liveModelLimits(provider.id, modelId))?.maxOutputTokens
	);
	const reserve = outputLimit ?? DEFAULT_MODEL_OUTPUT_TOKENS;
	const maxTokens = contextWindow
		? Math.min(reserve, Math.max(1, contextWindow - MODEL_CONTEXT_SAFETY_TOKENS - 2_048))
		: reserve;
	const inputLimit = modelInputLimit(provider.id, modelId, maxTokens, contextWindow);
	const maxInputTokens = compactHistory ? Math.min(inputLimit, 200_000) : inputLimit;
	const contextInput = {
		systemPrompt,
		protectedSystemPrompt,
		contextMessages,
		messages,
		tools,
		maxInputTokens,
		maxTurnInputTokens: inputLimit,
		contextWindow,
	};
	let context;
	if (compactHistory && contextWindow) {
		context = fitModelContext({ ...contextInput, maxInputTokens: Infinity });
		if (context.estimatedTokens >= Math.min(inputLimit * 0.8, maxInputTokens)) {
			const fitted =
				context.estimatedTokens > maxInputTokens ? fitModelContext(contextInput) : undefined;
			const compacted = await compactHistory();
			if (compacted) {
				yield {
					type: 'history_compacted',
					summary: compacted.summary,
					userIndex: compacted.userIndex,
				};
				context = fitModelContext({ ...contextInput, messages: compacted.messages });
			} else if (fitted) {
				context = fitted;
			}
		}
	} else {
		context = fitModelContext(contextInput);
	}
	onContextAccepted?.(context.systemPrompt);
	const contextUsage = {
		providerId: provider.id,
		modelId,
		inputTokens: context.estimatedTokens,
		outputTokens: 0,
		estimated: true,
		contextWindow,
	};
	yield { type: 'context_usage', context: contextUsage };
	const hookEvent = {
		agent: input.toolProfile ?? 'chat',
		agentId: input.agentId,
		runId: input.runId,
		sessionId: input.scope?.sessionId ?? input.sessionId,
	};
	const hookModel = {
		id: modelId,
		provider: provider.id,
		effort: input.effort,
		contextWindow,
		maxTokens: outputLimit === undefined ? undefined : maxTokens,
		options: modelOptions,
	};
	await runPluginHooks('PRE_MODEL_TURN', {
		...hookEvent,
		model: hookModel,
		estimatedInputTokens: context.estimatedTokens,
		messageCount: context.messages.length,
		toolCount: context.tools.length,
	});
	let bounded = outputLimit === undefined;
	for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
		let timing: { durationMs?: number; firstTokenLatencyMs?: number } = {};
		let visibleOutput = false;
		let content = '';
		let model = modelId;
		let stopReason: string | undefined;
		let usage: ModelTurn['usage'];
		const providerItems: MessageContentBlock[] = [];
		const pending = new Map<string, { name: string; argsText: string; masked?: string }>();
		const asked = chatBudget ? yield* chatBudget.beforeCall(context.estimatedTokens, maxTokens, signal) : undefined;
		let invoked = false;
		const lease = providerLimiter
			? await providerLimiter.acquire(provider.id.trim().toLowerCase(), signal)
			: undefined;
		let retryDelay: number | undefined;
		let busy = false;
		let again = false;
		let refused = false;
		let overflow: LlmContextOverflowError | undefined;
		let settleUsage: ((usage?: import('../types').SessionUsage, cost?: number) => void) | undefined;
		if (lease) {
			yield {
				type: 'provider_queue_metrics',
				providerId: provider.id,
				queueDelayMs: lease.queueDelayMs,
				attempt,
			};
		}
		// Sized only once the call may go, so what sibling subagents spent while it waited is counted.
		const left = budget?.left(context.estimatedTokens) ?? Number.POSITIVE_INFINITY;
		const outputTokens =
			asked ?? (left < DEFAULT_MODEL_OUTPUT_TOKENS ? maxTokens : Math.min(maxTokens, left));
		// A model that declares no maximum is told what the ceiling leaves, so one reply cannot pass it.
		const ceiling =
			bounded && asked === undefined && Number.isFinite(left)
				? Math.max(
						outputTokens,
						Math.floor(Math.min(left, (contextWindow ?? Infinity) - context.estimatedTokens - MODEL_CONTEXT_SAFETY_TOKENS))
					)
				: undefined;

		try {
			signal.throwIfAborted();
			settleUsage = budget?.reserveModel(
				context.estimatedTokens,
				outputTokens,
				free
					? 0
					: price(
							{ inputTokens: context.estimatedTokens, outputTokens },
							rates(provider.id, modelId).pricing
						).costMicros
			);
			invoked = true;
			for await (const event of llm.stream({
				provider,
				model,
				effort: input.effort,
				systemPrompt: context.systemPrompt,
				messages: context.messages,
				tools: context.tools,
				maxTokens: ceiling ?? (outputLimit === undefined && outputTokens === maxTokens ? undefined : outputTokens),
				options: modelOptions,
				signal,
				streaming,
				...(alive ? { alive } : {}),
				...(input.sessionId ? { sessionId: input.sessionId } : {}),
			})) {
				if (event.type === 'model_call_start') {
					yield {
						...event,
						prefix: prefixHashes(context.systemPrompt, context.tools, context.messages),
						purpose: input.task,
						providerId: provider.id,
					};
					continue;
				}
				if (
					event.type === 'model_call_delta' ||
					event.type === 'model_tool_call_start' ||
					event.type === 'model_tool_call_args_delta'
				) {
					visibleOutput = true;
				}
				if (event.type === 'model_call_delta') content += event.delta;
				if (event.type === 'model_provider_item') {
					providerItems.push({
						type: 'provider_item',
						provider: event.provider,
						item: event.item,
					});
				}
				if (event.type === 'model_tool_call_start') {
					pending.set(event.id, { name: event.name, argsText: '' });
				}
				if (event.type === 'model_tool_call_args_delta') {
					const toolCall = pending.get(event.id);
					if (toolCall) toolCall.argsText += event.jsonDelta;
				}
				if (event.type === 'model_tool_call_end' && event.masked !== undefined) {
					const toolCall = pending.get(event.id);
					if (toolCall) toolCall.masked = event.masked;
				}
				if (event.type === 'model_call_end') {
					model = event.model;
					stopReason = event.stopReason;
					timing = {
						durationMs: event.durationMs,
						firstTokenLatencyMs: event.firstTokenLatencyMs,
					};
					const loadedWindow = (await resolveContextWindow(provider, modelId)) ?? contextWindow;
					usage = {
						...event.usage,
						context: {
							...contextUsage,
							contextWindow: loadedWindow,
							inputTokens:
								event.usage?.inputTokens && event.usage.inputTokens > 0
									? event.usage.inputTokens
									: context.estimatedTokens,
							outputTokens:
								event.usage?.outputTokens && event.usage.outputTokens > 0
									? event.usage.outputTokens
									: Math.ceil(
											Buffer.byteLength(
												content + [...pending.values()].map((call) => call.argsText).join(''),
												'utf8'
											) / 3
										),
							estimated: !(
								event.usage?.inputTokens &&
								event.usage.inputTokens > 0 &&
								event.usage.outputTokens !== undefined &&
								(event.usage.outputTokens > 0 || (!content && pending.size === 0))
							),
						},
					};
					if (usage.context?.estimated) {
						const estimated = estimate(
							event.usage,
							usage.context,
							rates(provider.id, modelId).pricing,
							local(provider.id, modelId)
						);
						if (estimated !== event.usage) usage = { ...estimated, context: usage.context };
					}
					yield {
						...event,
						usage,
						retryCount: attempt,
						purpose: input.task,
						providerId: provider.id,
					};
					if (
						loadedWindow &&
						loadedWindow !== contextWindow &&
						context.estimatedTokens > loadedWindow
					)
						throw new Error(
							phrase('contextLoadedSmall', { estimatedTokens: context.estimatedTokens, loadedWindow })
						);
					continue;
				}
				yield event;
			}

			// A reply can also stop at the model's own maximum, long before the run's ceiling.
			const spent =
				ceiling !== undefined &&
				stopReason === 'max_tokens' &&
				(usage?.context?.outputTokens ?? 0) >= Math.floor(left);
			if (budget && spent) budget.exhausted = true;
			const turn: ModelTurn = {
				content,
				model,
				stopReason,
				...(outputTokens < maxTokens || spent ? { budgetCapped: true } : {}),
				usage,
				providerItems: mergeProviderItems(providerItems),
				toolCalls: [...pending].map(([id, toolCall]) => ({
					id,
					name: toolCall.name,
					args: parseToolArgs(toolCall.argsText),
					...(toolCall.masked !== undefined ? { masked: parseToolArgs(toolCall.masked) } : {}),
				})),
			};
			void runPluginHooks('POST_MODEL_TURN', {
				...hookEvent,
				model: { ...hookModel, id: model },
				stopReason,
				usage,
				retryCount: attempt,
				...timing,
				content,
				toolCalls: turn.toolCalls.map(({ id, name }) => ({ id, name })),
			});
			if (chatBudget) {
				chatBudget.record(
					usage?.context
						? usage.context.inputTokens + usage.context.outputTokens
						: context.estimatedTokens + outputTokens
				);
				invoked = false;
				yield* chatBudget.warnings();
			}
			return turn;
		} catch (error) {
			// A call the provider turned away for load was not billed, so its reservation is given back unspent.
			const status = (error as { status?: unknown } | undefined)?.status;
			// A provider may refuse a cap above the model's own maximum, or count it against a rate limit or a balance: then none is sent.
			const unwanted =
				invoked &&
				ceiling !== undefined &&
				!visibleOutput &&
				!signal.aborted &&
				(status === 429 || !isTransientModelError(error));
			if (unwanted) bounded = false;
			refused = !visibleOutput && (status === 429 || status === 529 || unwanted);
			if (error instanceof ModelCallBusy && !signal.aborted) busy = true;
			else if (unwanted && status !== 429) again = true;
			else if (signal.aborted || budget?.exhausted || visibleOutput || attempt >= maxRetries) throw error;
			else if (compactHistory && error instanceof LlmContextOverflowError) overflow = error;
			else if (error instanceof LlmContextOverflowError || !isTransientModelError(error)) throw error;
			else retryDelay = retryAfterMs(error) ?? 1_000 * 4 ** attempt * (0.75 + Math.random() / 2);
		} finally {
			settleUsage?.(
				usage
					? {
							inputTokens: usage.context?.inputTokens ?? usage.inputTokens ?? 0,
							outputTokens: usage.context?.outputTokens ?? usage.outputTokens ?? 0,
						}
					: refused
						? { inputTokens: 0, outputTokens: 0 }
						: undefined,
				free || usage?.local || refused ? 0 : usage?.costMicros
			);
			if (invoked && visibleOutput) chatBudget?.record(context.estimatedTokens + outputTokens);
			lease?.release();
		}
		// Sibling subagents' calls fill the run's token room for now: wait for one to settle, without using up a retry.
		if (busy || again) {
			if (busy) await budget?.settled(signal);
			attempt -= 1;
			continue;
		}
		if (overflow) {
			const compacted = await compactHistory?.();
			if (!compacted) throw overflow;
			yield {
				type: 'history_compacted',
				summary: compacted.summary,
				userIndex: compacted.userIndex,
			};
			context = fitModelContext({ ...contextInput, messages: compacted.messages });
			yield { type: 'context_usage', context: { ...contextUsage, inputTokens: context.estimatedTokens } };
			continue;
		}
		if (chatBudget) yield* chatBudget.warnings();
		yield { type: 'model_retry', attempt: attempt + 2, attempts: maxRetries + 1 };
		if (retryDelay !== undefined) await wait(retryDelay, undefined, { signal });
	}

	return { content: '', model: modelId, toolCalls: [] };
}
