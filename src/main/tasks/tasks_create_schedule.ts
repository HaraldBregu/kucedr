import { randomUUID } from 'node:crypto';
import { chatHarness } from '../../shared/harness';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { currentWorkspace } from '../workspaces/current';
import { activate } from './tasks_activate';
import { create } from './tasks_create';
import { normalizeCeilings } from './tasks_normalize_ceilings';
import { normalizeCron } from './tasks_normalize_cron';
import { normalizeFolder } from './tasks_normalize_folder';
import { normalizeNames } from './tasks_normalize_names';
import { normalizeQueue } from './tasks_normalize_queue';
import { normalizeTrigger } from './tasks_normalize_trigger';
import { normalizeModel } from './tasks_normalize_model';
import { normalizeTools } from './tasks_normalize_tools';
import { starts } from './tasks_starts';
import type { TaskSchedule, TaskScheduleCreateRequest } from './tasks_types';

export function createSchedule(request: TaskScheduleCreateRequest): TaskSchedule {
	const { id: workspaceId, files: workspaceFiles } = currentWorkspace();
	const folder = request.folder ? normalizeFolder(request.folder) : undefined;
	const files = folder ?? workspaceFiles;
	// A task runs on a coding agent or on a model, never both.
	const harness = chatHarness(request.harness);
	const now = new Date();
	const nowIso = now.toISOString();
	const id = randomUUID();
	const schedule: TaskSchedule = {
		id,
		name: request.name.trim(),
		description: request.description?.trim(),
		cronExpression:
			request.cronExpression === undefined ? undefined : normalizeCron(request.cronExpression),
		...(request.pending ? { pending: true } : {}),
		...(request.disabled ? { disabled: true } : {}),
		prompt: request.prompt.trim(),
		toolsAllow: request.toolsAllow && normalizeTools(request.toolsAllow),
		...(request.skills ? { skills: normalizeNames(request.skills, 'skills') } : {}),
		...(request.mcp ? { mcp: normalizeNames(request.mcp, 'MCP tools') } : {}),
		...(folder ? { folder } : {}),
		...(request.model && !harness ? { model: normalizeModel(request.model) } : {}),
		...(harness ? { harness } : {}),
		...(request.originChatId ? { originChatId: request.originChatId } : {}),
		...(request.ceilings ? { ceilings: normalizeCeilings(request.ceilings) } : {}),
		...(request.queue ? { queue: normalizeQueue(request.queue) } : {}),
		...(request.propose ? { propose: true } : {}),
		...(request.fileTrigger ? { fileTrigger: normalizeTrigger(request.fileTrigger, files) } : {}),
		...(request.effort && request.model && !harness ? { effort: request.effort } : {}),
		...(request.trigger ? starts(request.trigger, id, files) : {}),
		...(request.catchUp === undefined ? {} : { catchUp: request.catchUp }),
		sessionIds: [],
		...(workspaceId === DEFAULT_WORKSPACE ? {} : { workspaceId }),
		createdAt: nowIso,
		updatedAt: nowIso,
	};
	return activate(create(schedule));
}
