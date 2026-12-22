import path from 'node:path';
import type { Workspace } from '../workspaces/types';

export const MEMORY_FILE = 'MEMORY.md';
// The memory as it was before the last tidy-up.
export const MEMORY_COPY_FILE = 'MEMORY.before-tidy.md';
export const MEMORY_SETTINGS_FILE = 'settings.json';

export function memoryPath(workspace: Workspace): string {
	return path.join(workspace.memory, MEMORY_FILE);
}
