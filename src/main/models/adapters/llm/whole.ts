import { cut } from './cut';
import type { LlmProviderEvent } from './llm_types';

// Hands a reply on only once it is complete: one that was cut fails, so the call can go again, since nothing of it was shown.
export async function* whole(
	events: AsyncIterable<LlmProviderEvent>,
	signal: AbortSignal | undefined
): AsyncIterable<LlmProviderEvent> {
	const held: LlmProviderEvent[] = [];
	for await (const event of events) {
		const last = held.at(-1);
		if (event.type === 'text_delta' && last?.type === 'text_delta')
			held[held.length - 1] = { ...last, text: last.text + event.text };
		else if (event.type === 'tool_call_args_delta' && last?.type === 'tool_call_args_delta' && last.id === event.id)
			held[held.length - 1] = { ...last, jsonDelta: last.jsonDelta + event.jsonDelta };
		else if (event.type === 'message_end' && event.stopReason === 'cut') throw cut();
		else held.push(event);
	}
	signal?.throwIfAborted();
	yield* held;
}
