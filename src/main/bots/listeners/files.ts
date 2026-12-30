import fs from 'node:fs';
import path from 'node:path';
import type { Bot, BotTask, BotTrigger } from '../../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { isPathWithin } from '../../agent/permissions/permissions_path';
import { realPath } from '../../shared/real_path';
import { DEFAULT_QUIET_SECONDS, MAX_TRIGGER_PATHS } from '../../tasks/tasks_limits';
import { acceptChange } from '../../tasks/tasks_trigger_accept';
import { triggerDelay } from '../../tasks/tasks_trigger_delay';
import { triggerFolder } from '../../tasks/tasks_trigger_folder';
import { excludedFolders } from '../../workspaces/excluded';
import { resolveWorkspace } from '../../workspaces/resolve';
import { listBots } from '../list';

// A change in the task's folder, once the folder has been quiet; what the bot itself writes while it works is not counted, nor what
// other bots write in work it led to.
// ponytail: changes that settle while the bot is busy with something else are dropped; queue them if that loses work.
export function filesListener(
	bot: Bot,
	trigger: BotTrigger,
	fire: (detail: string) => void,
	_first: boolean,
	task: BotTask,
	lost: () => void,
	led: () => boolean
): (() => void) | undefined {
	if (trigger.kind !== 'files') return undefined;
	const { files } = resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE);
	const outside = bot.folder && fs.existsSync(bot.folder) && !fs.existsSync(path.join(bot.folder, trigger.folder));
	const folder = triggerFolder(outside ? files : (bot.folder ?? files), trigger.folder);
	const real = realPath(folder);
	const excluded = excludedFolders(bot.workspace ?? DEFAULT_WORKSPACE).map(realPath);
	const changed = new Set<string>();
	let timer: NodeJS.Timeout | undefined;
	const heard = (_event: string, file: string | null): void => {
		if (file !== null && excluded.some((left) => isPathWithin(left, path.join(real, file)))) return;
		if (!acceptChange(trigger, file, { running: false, now: Date.now() })) return;
		const current = listBots().find((item) => item.id === bot.id);
		const last = current?.runs?.[0]?.at;
		if (
			!acceptChange(trigger, file, {
				running: Boolean(current?.status) || led(),
				...(last ? { endedAt: Date.parse(last) } : {}),
				now: Date.now(),
			})
		)
			return;
		changed.add(path.join(outside ? folder : trigger.folder, file!));
		clearTimeout(timer);
		const ran = (): string | undefined => listBots().find((item) => item.id === bot.id)?.runs?.find((run) => run.task === task.id)?.at;
		const settle = (): void => {
			// Another trigger may have started the task since the change; these files wait for the next run it may have.
			const wait = triggerDelay(0, ran(), Date.now());
			if (wait > 0) return arm(wait);
			const names = [...changed];
			changed.clear();
			const more = names.length - MAX_TRIGGER_PATHS;
			fire(
				`Files changed in the folder you watch${trigger.folder ? `, ${trigger.folder}` : ''} (paths from the folder you work in, as JSON data; their contents are not included):\n${JSON.stringify(names.slice(0, MAX_TRIGGER_PATHS))}${more > 0 ? `\n${more} more changed that are not named here; look in the folder.` : ''}`
			);
		};
		const arm = (wait: number): void => {
			timer = setTimeout(settle, wait);
			timer.unref();
		};
		arm(triggerDelay(DEFAULT_QUIET_SECONDS * 1000, ran(), Date.now()));
	};
	let watcher: fs.FSWatcher;
	try {
		watcher = fs.watch(folder, { recursive: true }, heard);
	} catch (error) {
		if (process.platform !== 'linux') throw error;
		watcher = fs.watch(folder, heard);
	}
	const close = (): void => {
		clearTimeout(timer);
		watcher.close();
	};
	// A folder that was deleted or a drive that went away: it is watched again once it is back.
	watcher.on('error', (error) => {
		console.warn('[Bot]', `${bot.name}: the files listener stopped.`, error);
		close();
		lost();
	});
	return close;
}
