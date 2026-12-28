import { TASKS_BUILTIN_TOOL_IDS } from '../../shared/agent_tools';
import type { TaskSchedule } from './tasks_types';

// The built-in tools a run of the task does not have: every one a task may have and was not picked, so the MCP tools picked for it
// are not shut out. The skill tool goes with the skills picked; a task saved before skills could be picked keeps its own switch.
export function deniedTools({ toolsAllow, skills }: Pick<TaskSchedule, 'toolsAllow' | 'skills'>): string[] {
	const skill = skills ? skills.length > 0 : (toolsAllow?.includes('skill') ?? true);
	return [...TASKS_BUILTIN_TOOL_IDS].filter((id) => (id === 'skill' ? !skill : toolsAllow !== undefined && !toolsAllow.includes(id)));
}
