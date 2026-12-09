import type { ScriptRun } from '../../../../shared/run_types';
import { executionScope } from '../../execution/scope';

export function ownsRun(run: ScriptRun): boolean {
	const scope = executionScope.getStore();
	return scope !== undefined && run.chatId === scope.sessionId && run.source === scope.source;
}
