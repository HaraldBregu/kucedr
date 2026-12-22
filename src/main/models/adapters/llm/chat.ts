import OpenAI from 'openai';
import { content } from './content';
import { headers } from './headers';
import type { ModelReasoningEffort } from '../../../../shared/agent_types';
import type { ModelMetadata } from '../../../../shared/model_types';
import type { LlmProviderEvent, LlmStreamRequest } from './llm_types';
import { llmBuildChatMessages, llmThinkingEffort } from './llm_shared';
import { tokens } from './tokens';

export async function* chat(
	client: OpenAI,
	req: LlmStreamRequest,
	options: {
		reasoningContentEnabled: boolean;
		reasoningEffortEnabled: boolean;
		thinkingModeEnabled: boolean;
		model?: ModelMetadata;
	}
): AsyncIterable<LlmProviderEvent> {
	const tools: OpenAI.ChatCompletionTool[] = req.tools.map((tool) => ({
		type: 'function',
		function: {
			name: tool.name,
			description: tool.description,
			parameters: tool.schema as Record<string, unknown>,
		},
	}));
	const params: Record<string, unknown> = {
		...req.options,
		model: req.model,
		messages: llmBuildChatMessages(req.system, req.messages, {
			includeReasoningContent: options.reasoningContentEnabled,
			model: options.model,
			modelId: req.model,
			cacheSystem: options.model?.cache?.breakpoints?.includes('system'),
		}),
		tools: tools.length > 0 ? tools : undefined,
		tool_choice: tools.length > 0 ? (req.options?.tool_choice ?? 'auto') : undefined,
		...(options.model?.outputTokensField === 'max_completion_tokens'
			? { max_tokens: undefined, max_completion_tokens: req.maxTokens ?? req.options?.max_completion_tokens }
			: { max_tokens: req.maxTokens }),
		stream: false,
		stream_options: undefined,
	};
	if (options.thinkingModeEnabled) {
		params.thinking = { type: req.effort === 'none' ? 'disabled' : 'enabled' };
	}
	if (options.reasoningEffortEnabled) {
		const effort = llmThinkingEffort(req.effort as ModelReasoningEffort | undefined);
		if (effort) params.reasoning_effort = effort;
	}
	const response = await client.chat.completions.create(
		params as unknown as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming,
		{ signal: req.signal, headers: headers(options.model?.cache, req.sessionId) }
	);
	const choice = response.choices[0];

	yield { type: 'message_start' };
	const text = content(choice?.message.content);
	if (text) yield { type: 'text_delta', text };
	const reasoningContent = (choice?.message as { reasoning_content?: unknown } | undefined)
		?.reasoning_content;
	if (
		options.reasoningContentEnabled &&
		typeof reasoningContent === 'string' &&
		reasoningContent.length > 0
	) {
		yield { type: 'reasoning_item', provider: 'deepseek', item: reasoningContent };
	}
	for (const toolCall of choice?.message.tool_calls ?? []) {
		if (toolCall.type !== 'function') continue;
		yield { type: 'tool_call_start', id: toolCall.id, name: toolCall.function.name };
		const extra = (toolCall as { extra_content?: unknown }).extra_content;
		if (extra)
			yield {
				type: 'reasoning_item',
				provider: 'google',
				item: { id: toolCall.id, model: req.model, extra_content: extra },
			};
		if (toolCall.function.arguments) {
			yield {
				type: 'tool_call_args_delta',
				id: toolCall.id,
				jsonDelta: toolCall.function.arguments,
			};
		}
		yield { type: 'tool_call_end', id: toolCall.id };
	}
	const stopReason =
		choice?.finish_reason === 'tool_calls'
			? 'tool_calls'
			: choice?.finish_reason === 'length'
				? 'max_tokens'
				: 'end_turn';
	yield {
		type: 'message_end',
		stopReason,
		usage: tokens(
			{
				inputTokens: response.usage?.prompt_tokens ?? 0,
				outputTokens: response.usage?.completion_tokens ?? 0,
				cachedTokens:
					response.usage?.prompt_tokens_details?.cached_tokens ??
					(response.usage as { prompt_cache_hit_tokens?: number } | undefined)
						?.prompt_cache_hit_tokens,
			},
			response,
			options.model?.cache,
			options.model?.costUsdPath,
			options.model?.gateway
		),
	};
}
