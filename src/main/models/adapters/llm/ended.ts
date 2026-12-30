import { cut } from './cut';
import type { LlmProviderEvent } from './llm_types';

// A stream that closes without its closing event was cut, unless the user stopped it: a reply that had not begun fails, one that
// had ends as cut.
export async function* ended(
	events: AsyncIterable<LlmProviderEvent>,
	signal: AbortSignal | undefined
): AsyncIterable<LlmProviderEvent> {
	let begun = false;
	for await (const event of events) {
		if (event.type === 'tool_call_start' || (event.type === 'text_delta' && event.text.trim())) begun = true;
		if (event.type !== 'message_end' || event.stopReason) {
			yield event;
			continue;
		}
		if (!begun && !signal?.aborted) throw cut();
		yield { ...event, stopReason: signal?.aborted ? 'end_turn' : 'cut' };
	}
}
