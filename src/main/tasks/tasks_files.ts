import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import type { TaskSchedule } from './tasks_types';

// The folder a task works in: its own, or its workspace's files.
export function taskFiles(schedule: Pick<TaskSchedule, 'folder' | 'workspaceId'>): string {
	return schedule.folder ?? resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).files;
}
