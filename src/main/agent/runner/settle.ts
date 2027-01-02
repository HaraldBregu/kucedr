import { LlmProviderAuthError } from '../../models/adapters/llm/llm_types';
import { ModelCallRefused } from '../execution/budget';
import { RunBudgetStopped } from '../execution/chat_budget';
import { addAssistantMessage, toResult, tryAppendRun, type SessionState } from '../session';
import type { RuntimeEvent, RuntimeInput } from '../types';
import { phrase } from '../../phrase';

// Every run ends the same way, whoever answered in it: its events are kept in the chat's run log, what stops it is told, and
// run_finished comes last.
export async function* settle(
	session: SessionState,
	input: Pick<RuntimeInput, 'runId'>,
	signal: AbortSignal,
	run: AsyncGenerator<RuntimeEvent>
): AsyncGenerator<RuntimeEvent> {
	let terminal = false;
	const timedOut = (): boolean => signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError';
	try {
		for await (const event of run) {
			tryAppendRun(session, event);
			yield event;
			if (event.type === 'run_finished') terminal = true;
		}
		if (!terminal && timedOut()) throw signal.reason;
	} catch (failure) {
		const error = timedOut() ? signal.reason : failure;
		if (error instanceof ModelCallRefused) {
			const content = phrase('budgetExhausted');
			session.finalText = content;
			const events: RuntimeEvent[] = [
				{ type: 'model_call_delta', delta: content },
				{ type: 'assistant_message', content, toolCalls: [] },
			];
			for (const event of events) {
				tryAppendRun(session, event);
				yield event;
			}
			addAssistantMessage(session, content, [], [], undefined, input.runId);
		}
		if (error instanceof RunBudgetStopped || error instanceof ModelCallRefused) {
			session.stopReason = 'budget_exhausted';
			const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
			tryAppendRun(session, event);
			yield event;
			return;
		}
		const errorEvent = {
			type: 'run_error',
			message: error instanceof Error ? error.message : String(error),
			...(error instanceof LlmProviderAuthError && error.provider ? { keyProvider: error.provider } : {}),
		} as const;
		tryAppendRun(session, errorEvent);
		yield errorEvent;
		if (!terminal) {
			session.stopReason = signal.aborted ? (timedOut() ? 'timeout' : 'cancelled') : 'error';
			const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
			tryAppendRun(session, event);
			yield event;
		}
		if (!signal.aborted) throw error;
		return;
	}
	if (!terminal) {
		session.stopReason = signal.aborted ? 'cancelled' : 'error';
		const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
		tryAppendRun(session, event);
		yield event;
	}
}
