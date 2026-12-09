import { activate } from './tasks_activate';
import { getSchedule } from './tasks_get_schedule';
import { normalizeCeilings } from './tasks_normalize_ceilings';
import { normalizeCron } from './tasks_normalize_cron';
import { normalizeTools } from './tasks_normalize_tools';
import { stopRun } from './tasks_stop_run';
import { unscheduleJob } from './tasks_unschedule_job';
import { update } from './tasks_update';
import type { TaskSchedule, TaskScheduleUpdateRequest } from './tasks_types';

export function updateSchedule(
	scheduleId: string,
	request: TaskScheduleUpdateRequest
): TaskSchedule {
	getSchedule(scheduleId);
	const now = new Date().toISOString();
	const patch: Partial<TaskSchedule> = { updatedAt: now };
	if (typeof request.name === 'string') patch.name = request.name.trim();
	if (typeof request.description === 'string') patch.description = request.description.trim();
	if (typeof request.cronExpression === 'string') {
		patch.cronExpression = normalizeCron(request.cronExpression);
	}
	if (typeof request.enabled === 'boolean') patch.enabled = request.enabled;
	if (request.enabled === true) patch.failures = 0;
	if (typeof request.prompt === 'string') patch.prompt = request.prompt.trim();
	if (request.toolsAllow) patch.toolsAllow = normalizeTools(request.toolsAllow);
	if (request.ceilings) patch.ceilings = normalizeCeilings(request.ceilings);
	if (typeof request.catchUp === 'boolean') patch.catchUp = request.catchUp;
	unscheduleJob(scheduleId);
	if (request.enabled === false) stopRun(scheduleId);
	return activate(update(scheduleId, patch));
}
