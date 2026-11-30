import { getTaskState, setTaskState } from './tasks_store';

/** Rewrites the tasks store so its prompts follow the vault's current state. */
export function rewriteTaskPrompts(): void {
	setTaskState(getTaskState());
}