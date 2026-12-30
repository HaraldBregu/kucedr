import fs from 'node:fs';
import path from 'node:path';
import { isPathWithin } from '../agent/permissions/permissions_path';
import { realPath } from '../shared/real_path';
import { excludedFolders } from '../workspaces/excluded';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { exists } from './tasks_exists';
import { taskFiles } from './tasks_files';
import { fire } from './tasks_fire';
import { DEFAULT_QUIET_SECONDS, MAX_TRIGGER_PATHS } from './tasks_limits';
import { ended, running, watchers } from './tasks_module_state';
import { requireSchedule } from './tasks_require_schedule';
import { acceptChange } from './tasks_trigger_accept';
import { triggerDelay } from './tasks_trigger_delay';
import { triggerFolder } from './tasks_trigger_folder';
import { unwatch } from './tasks_unwatch';
import type { TaskSchedule } from './tasks_types';

export function watch(schedule: TaskSchedule): void {
	unwatch(schedule.id);
	const trigger = schedule.fileTrigger;
	if (!trigger) return;
	const id = schedule.id;
	try {
		const folder = triggerFolder(taskFiles(schedule), trigger.folder);
		const real = realPath(folder);
		const excluded = excludedFolders(schedule.workspaceId ?? DEFAULT_WORKSPACE).map(realPath);
		const changed = new Set<string>();
		let timer: NodeJS.Timeout | undefined;
		const watcher = fs.watch(
			folder,
			{ recursive: process.platform !== 'linux' },
			(_event, file) => {
				const name = file === null ? null : String(file);
				if (name !== null && excluded.some((left) => isPathWithin(left, path.join(real, name)))) return;
				if (
					!acceptChange(trigger, name, {
						running: running.has(id),
						endedAt: ended.get(id),
						now: Date.now(),
					})
				)
					return;
				if (changed.size < MAX_TRIGGER_PATHS) changed.add(name!);
				clearTimeout(timer);
				const quietMs = (trigger.quietSeconds ?? DEFAULT_QUIET_SECONDS) * 1000;
				timer = setTimeout(
					() => {
						const names = [...changed];
						changed.clear();
						if (exists(id)) fire(id, 'files', names);
					},
					triggerDelay(quietMs, requireSchedule(id).lastRun?.at, Date.now())
				);
				timer.unref();
			}
		);
		watcher.on('error', () => {
			watchers.get(id)?.close();
			watchers.delete(id);
		});
		watchers.set(id, {
			close: () => {
				clearTimeout(timer);
				watcher.close();
			},
		});
	} catch (error) {
		console.warn('[Task]', `Schedule ${id} file trigger not started.`, error);
	}
}
