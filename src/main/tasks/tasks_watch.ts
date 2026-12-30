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
import { watched } from './tasks_watched';
import type { TaskSchedule } from './tasks_types';

export function watch(schedule: TaskSchedule): void {
	unwatch(schedule.id);
	const triggers = watched(schedule);
	if (!triggers.length) return;
	const id = schedule.id;
	const open = new Set<() => void>();
	const state: { close(): void; lost?: true } = {
		close: () => {
			for (const close of open) close();
		},
	};
	const lose = (): void => {
		state.lost = true;
		if (!open.size && watchers.get(id) === state) watchers.delete(id);
	};
	watchers.set(id, state);
	for (const trigger of triggers)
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
					if (changed.size < MAX_TRIGGER_PATHS) changed.add(triggers.length > 1 ? path.join(trigger.folder, name!) : name!);
					clearTimeout(timer);
					const quietMs = (trigger.quietSeconds ?? DEFAULT_QUIET_SECONDS) * 1000;
					const settle = (): void => {
						if (!exists(id)) return;
						// Another trigger may have started the task since the change; these files wait for the next run it may have.
						const wait = triggerDelay(running.has(id) ? quietMs : 0, requireSchedule(id).lastRun?.at, Date.now());
						if (wait > 0) return arm(wait);
						const names = [...changed];
						changed.clear();
						fire(id, 'files', names);
					};
					const arm = (wait: number): void => {
						timer = setTimeout(settle, wait);
						timer.unref();
					};
					arm(triggerDelay(quietMs, requireSchedule(id).lastRun?.at, Date.now()));
				}
			);
			const close = (): void => {
				clearTimeout(timer);
				watcher.close();
			};
			open.add(close);
			watcher.on('error', () => {
				close();
				open.delete(close);
				lose();
			});
		} catch (error) {
			console.warn('[Task]', `Schedule ${id} file trigger not started.`, error);
			lose();
		}
}
