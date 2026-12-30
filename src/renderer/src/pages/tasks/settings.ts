import type { Task } from '@/hooks/tasks';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';
import { taskStart } from './start';

export type SavedTask = Omit<Task, 'spend' | 'running' | 'nextRun' | 'held'>;

// What the form of a saved task holds before anything in it is changed.
export function taskSettings(task: SavedTask) {
	const model = (!task.harness && task.model) || null;
	return {
		name: task.name,
		prompt: task.prompt,
		toolsAllow: task.toolsAllow ?? TASK_TOOLS.map((tool) => tool.id),
		skills: task.skills ?? (task.toolsAllow && !task.toolsAllow.includes('skill') ? [] : undefined),
		mcp: task.mcp ?? (task.toolsAllow && []),
		folder: task.folder ?? null,
		propose: task.propose === true,
		ceilings: task.ceilings ?? {},
		model,
		effort: (model && task.effort) || null,
		harness: task.harness ?? null,
		trigger: taskStart(task) ?? null,
	};
}
