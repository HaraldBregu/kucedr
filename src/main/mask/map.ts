import type { LlmStreamRequest } from '../models/adapters/llm/llm_types';

// Applies fn to every piece of text in the request the model reads: the system prompt, message
// text, past tool arguments and tool results. Images, documents and provider reasoning items are
// left as they are.
export function map(request: LlmStreamRequest, fn: (text: string) => string): LlmStreamRequest {
	const deep = (value: unknown): unknown => {
		if (typeof value === 'string') return fn(value);
		if (Array.isArray(value)) return value.map(deep);
		if (value && typeof value === 'object')
			return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deep(item)]));
		return value;
	};
	return {
		...request,
		system: fn(request.system),
		messages: request.messages.map((entry) => {
			if (entry.role === 'user')
				return {
					...entry,
					content:
						typeof entry.content === 'string'
							? fn(entry.content)
							: entry.content.map((block) => (block.type === 'text' ? { ...block, text: fn(block.text) } : block)),
				};
			if (entry.role === 'assistant')
				return {
					...entry,
					content: entry.content.map((block) => {
						if (block.type === 'text') return { ...block, text: fn(block.text) };
						if (block.type === 'tool_use') return { ...block, toolArgs: deep(block.toolArgs) };
						return block;
					}),
				};
			return {
				...entry,
				content: entry.content.map((block) => (block.type === 'text' ? { ...block, text: fn(block.text) } : block)),
			};
		}),
	};
}
