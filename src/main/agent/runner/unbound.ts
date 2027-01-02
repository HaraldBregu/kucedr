import { dropThinking } from '../session/session_drop_thinking';
import type { SessionState } from '../session';
import type { RuntimeEvent } from '../types';
import type { ModelTurn } from './run_loop_types';

export async function* unbound(session: SessionState, turn: AsyncGenerator<RuntimeEvent, ModelTurn>): AsyncGenerator<RuntimeEvent, ModelTurn | undefined> {
	try {
		return yield* turn;
	} catch (error) {
		if (!(error instanceof Error && error.message.includes('bound to a different conversation')) || !dropThinking(session)) throw error;
		return undefined;
	}
}
