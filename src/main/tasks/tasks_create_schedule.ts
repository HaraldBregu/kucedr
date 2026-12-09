import { randomUUID } from 'node:crypto';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { currentWorkspace } from '../workspaces/current';
import { activate } from './tasks_activate';
import { create } from './tasks_create';
import { normalizeCeilings } from './tasks_normalize_ceilings';
import { normalizeCron } from './tasks_normalize_cron';
import { normalizeQueue } from './tasks_normalize_queue';
import { normalizeTrigger } from './tasks_normalize_trigger';
import { normalizeModel } from './tasks_normalize_model';
import { normalizeTools } from './tasks_normalize_tools';
import type { TaskSchedule, TaskScheduleCreateRequest } from './tasks_types';

export function createSchedule(request: TaskScheduleCreateRequest): TaskSchedule {
	const { id: workspaceId, files } = currentWorkspace();
	const now = new Date();
	const nowIso = now.toISOString();
	const schedule: TaskSchedule = {
		id: randomUUID(),
		name: request.name.trim(),
		description: request.description?.trim(),
		cronExpression:
			request.cronExpression === undefined ? undefined : normalizeCron(request.cronExpression),
		enabled: request.enabled ?? true,
		prompt: request.prompt.trim(),
		toolsAllow: request.toolsAllow && normalizeTools(request.toolsAllow),
		...(request.model ? { model: normalizeModel(request.model) } : {}),
		...(request.originChatId ? { originChatId: request.originChatId } : {}),
		...(request.ceilings ? { ceilings: normalizeCeilings(request.ceilings) } : {}),
		...(request.queue ? { queue: normalizeQueue(request.queue) } : {}),
		...(request.propose ? { propose: true } : {}),
		...(request.catchUp ? { catchUp: true } : {}),
		...(request.fileTrigger ? { fileTrigger: normalizeTrigger(request.fileTrigger, files) } : {}),
		sessionIds: [],
		...(workspaceId === DEFAULT_WORKSPACE ? {} : { workspaceId }),
		createdAt: nowIso,
		updatedAt: nowIso,
	};
	return activate(create(schedule));
}
