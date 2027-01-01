import { dropPages } from '../bots/drop_pages';
import { chatHarness } from '../../shared/harness';
import { activate } from './tasks_activate';
import { currentWorkspace } from '../workspaces/current';
import { getSchedule } from './tasks_get_schedule';
import { waiting, watchers } from './tasks_module_state';
import { normalizeCeilings } from './tasks_normalize_ceilings';
import { normalizeCron } from './tasks_normalize_cron';
import { normalizeFolder } from './tasks_normalize_folder';
import { normalizeNames } from './tasks_normalize_names';
import { normalizeQueue } from './tasks_normalize_queue';
import { normalizeTrigger } from './tasks_normalize_trigger';
import { normalizeModel } from './tasks_normalize_model';
import { normalizeTools } from './tasks_normalize_tools';
import { pageDir } from './tasks_page_dir';
import { signals } from './tasks_signals';
import { watched } from './tasks_watched';
import { sameStart } from './tasks_same_start';
import { starts } from './tasks_starts';
import { stopRun } from './tasks_stop_run';
import { unscheduleJob } from './tasks_unschedule_job';
import { update } from './tasks_update';
import type { TaskSchedule, TaskScheduleUpdateRequest } from './tasks_types';

export function updateSchedule(
	scheduleId: string,
	request: TaskScheduleUpdateRequest
): TaskSchedule {
	const current = getSchedule(scheduleId);
	const { ceilings, runs } = current;
	const now = new Date().toISOString();
	const patch: Partial<TaskSchedule> = { updatedAt: now };
	if (typeof request.name === 'string') patch.name = request.name.trim();
	if (typeof request.description === 'string') patch.description = request.description.trim();
	if (typeof request.cronExpression === 'string') {
		patch.cronExpression = normalizeCron(request.cronExpression);
	}
	if (request.pending) patch.pending = true;
	if (typeof request.disabled === 'boolean') patch.disabled = request.disabled || undefined;
	// Switched on again, its times count from now: one that came while it was off is not caught up.
	if (current.disabled && request.disabled === false) patch.since = now;
	if (typeof request.prompt === 'string') patch.prompt = request.prompt.trim();
	if (request.toolsAllow) patch.toolsAllow = normalizeTools(request.toolsAllow);
	if (request.skills) patch.skills = normalizeNames(request.skills, 'skills');
	if (request.mcp) patch.mcp = normalizeNames(request.mcp, 'MCP tools');
	if (request.folder !== undefined) patch.folder = request.folder === null ? undefined : normalizeFolder(request.folder);
	// A files trigger is relative to the folder the task works in, so a new folder must hold it too.
	const files = ('folder' in patch ? patch.folder : current.folder) ?? currentWorkspace().files;
	if ('folder' in patch && request.trigger === undefined) {
		if (current.fileTrigger && request.fileTrigger === undefined) patch.fileTrigger = normalizeTrigger(current.fileTrigger, files);
		patch.also = current.also?.map((trigger) => (trigger.kind === 'files' ? { kind: 'files', folder: normalizeTrigger({ folder: trigger.folder }, files).folder } : trigger));
	}
	if (request.model !== undefined)
		patch.model = request.model === null ? undefined : normalizeModel(request.model);
	if (request.queue !== undefined) patch.queue = normalizeQueue(request.queue, getSchedule(scheduleId).queue);
	if (request.ceilings) {
		patch.ceilings = normalizeCeilings(request.ceilings);
		if (runs?.[0]?.stopped === 'month' && patch.ceilings.monthMicros !== ceilings?.monthMicros) {
			const { stopped: _stopped, ...last } = runs[0];
			patch.runs = [last, ...runs.slice(1)];
		}
	}
	if (typeof request.propose === 'boolean') patch.propose = request.propose;
	if (request.fileTrigger !== undefined)
		patch.fileTrigger =
			request.fileTrigger === null
				? undefined
				: normalizeTrigger(request.fileTrigger, files);
	if (request.effort !== undefined) patch.effort = request.effort ?? undefined;
	if (request.harness !== undefined) patch.harness = chatHarness(request.harness);
	if (patch.harness) patch.model = undefined;
	else if (patch.model) patch.harness = undefined;
	if ('model' in patch && !patch.model) patch.effort = undefined;
	if (request.trigger !== undefined)
		Object.assign(patch, starts(request.trigger, scheduleId, files, current));
	if (typeof request.catchUp === 'boolean') patch.catchUp = request.catchUp;
	if (request.pending || request.disabled) stopRun(scheduleId);
	const same = sameStart(current, { ...current, ...patch });
	// What listens goes on as it is, with the changed files it has gathered; a folder whose watch broke off is watched again.
	if (same && (!watched(current).length || (watchers.has(scheduleId) && !watchers.get(scheduleId)?.lost))) return update(scheduleId, patch);
	unscheduleJob(scheduleId);
	if (!same) waiting.delete(scheduleId);
	const next = update(scheduleId, patch);
	dropPages(pageDir(), scheduleId, signals(next));
	return activate(next);
}
