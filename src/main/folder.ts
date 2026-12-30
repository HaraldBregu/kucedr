import { existsSync } from 'node:fs';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { isUuid } from './agent/session/session_is_uuid';
import { sessionWorktree } from './agent/session/session_worktree';
import { sessionBot } from './bots/session';
import { channelWorkspace } from './channels/workspace';
import { listSchedules } from './tasks';
import { taskFiles } from './tasks/tasks_files';
import { currentWorkspace } from './workspaces/current';
import { resolveWorkspace } from './workspaces/resolve';

export function sessionFolder(sessionId: string): string | undefined {
	const tree = isUuid(sessionId) ? sessionWorktree(currentWorkspace().sessions, sessionId) : undefined;
	if (tree) return existsSync(tree.folder) ? tree.folder : undefined;
	const bot = isUuid(sessionId) ? sessionBot(currentWorkspace().sessions, sessionId) : undefined;
	const task = bot ? undefined : listSchedules().find((schedule) => schedule.sessionIds.includes(sessionId));
	const folder = bot
		? (bot.folder ?? resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE).files)
		: task
			? taskFiles(task)
			: (channelWorkspace(sessionId) ?? currentWorkspace()).files;
	return existsSync(folder) ? folder : undefined;
}
