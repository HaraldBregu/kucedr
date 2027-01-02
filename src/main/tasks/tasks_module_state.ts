import type { TaskJobHandle } from './tasks_internal_types';
import type { TaskRunner, TaskTrigger } from './tasks_types';

export const tasks = new Map<string, TaskJobHandle>();
export const running = new Map<string, AbortController>();
// The running ones on a coding agent.
export const coded = new Set<string>();
export const ended = new Map<string, number>();
export const waiting = new Map<string, { by: TaskTrigger; changed?: string[]; detail?: string; chain?: readonly string[] }>();
// lost: one of the task's folders is not watched, as it could not be or its watch broke off.
export const watchers = new Map<string, { close(): void; lost?: true }>();
export const listeners = new Map<string, () => void>();
export const chains = new Map<string, readonly string[]>();
export let enabled = true;
export let runner: TaskRunner | undefined;

export function setTaskEnabled(value: boolean): void {
	enabled = value;
}

export function setTaskRunner(value: TaskRunner | undefined): void {
	runner = value;
}
