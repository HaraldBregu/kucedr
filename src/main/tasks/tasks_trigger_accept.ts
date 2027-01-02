import path from 'node:path';
import { LITTER_FILES, LITTER_FOLDERS } from '../shared/litter';
import { SELF_QUIET_MS } from './tasks_limits';
import type { TaskFileTrigger } from './tasks_types';

export interface TriggerState {
	running: boolean;
	endedAt?: number;
	now: number;
}

export function acceptChange(
	trigger: TaskFileTrigger,
	file: string | null,
	state: TriggerState
): boolean {
	if (!file || state.running) return false;
	if (state.endedAt !== undefined && state.now - state.endedAt < SELF_QUIET_MS) return false;
	if (file.split(path.sep).some((part) => LITTER_FILES.has(part) || LITTER_FOLDERS.has(part) || part.startsWith('._'))) return false;
	return !trigger.suffix || file.toLowerCase().endsWith(trigger.suffix.toLowerCase());
}
