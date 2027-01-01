import { existsSync, realpathSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow, dialog, shell } from 'electron';
import type { AgentSessionSummary } from '../../shared/agent_types';
import type { BotChange, BotInput, BotPauseTarget } from '../../shared/bot';
import { AgentChannels, BotChannels } from '../../shared/ipc_channels_definitions';
import { chatPrograms, type ChatProgram } from '../../shared/terminal';
import { isUuid } from '../agent/session/session_is_uuid';
import { pendingBots } from '../agent/session/session_pending_bots';
import { startInfo } from '../agent/session/session_start_info';
import type { AppRegistry } from '../apps/app_registry';
import type { MemoryService } from '../../shared/memory_types';
import { loadNotes } from '../bots/board/load';
import { unpostNote } from '../bots/board/unpost';
import { botMemory } from '../bots/memory';
import { copyBot } from '../bots/copy';
import { createBot } from '../bots/create';
import type { BotHarness } from '../bots/harness';
import { listBots } from '../bots/list';
import { listenBots } from '../bots/listen';
import { memoryFor } from '../memory/for';
import { memoryPath } from '../memory/path';
import { mergeBot } from '../bots/merge';
import { moveBot } from '../bots/move';
import { pauseTask } from '../bots/pause';
import { removeBot } from '../bots/remove';
import { sessionBot } from '../bots/session';
import { hookOpen } from '../tasks/tasks_hook_open';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { ShellDetector } from '../terminal/shell';
import { updateBot } from '../bots/update';
import { workspaceBots } from '../bots/workspace';
import { currentWorkspace } from '../workspaces/current';
import { resolveWorkspace } from '../workspaces/resolve';
import { workspaceScope } from '../workspaces/scope';
import { sendToWorkspace } from '../workspaces/send';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export class BotsIpc {
	readonly name = 'bots';
	register({
		windows,
		apps,
		bots,
	}: {
		windows: WindowContextManager;
		apps: AppRegistry;
		bots: Pick<BotHarness, 'atWork' | 'dropShells' | 'listSessions' | 'moveSession' | 'pause' | 'runTask' | 'stopBot' | 'stopTask' | 'terminals'>;
	}): void {
		const trusted = new TrustedRenderer(windows, apps);
		const changed = (...workspaces: string[]): void => {
			listenBots();
			for (const id of new Set(workspaces)) sendToWorkspace(id, AgentChannels.sessionsChanged);
		};
		registerQueryWithEvent(BotChannels.list, (event) => {
			trusted.assert(event);
			return workspaceBots(currentWorkspace().id);
		});
		registerQueryWithEvent(BotChannels.all, (event) => {
			trusted.assert(event);
			const listed = new Map<string, AgentSessionSummary[]>();
			return listBots().flatMap((bot) => {
				try {
					const workspace = resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE);
					const chats = listed.get(workspace.id) ?? workspaceScope.run(workspace, () => bots.listSessions());
					listed.set(workspace.id, chats);
					const own = chats.filter((chat) => chat.bot === bot.id);
					return [{ bot, chats: own.filter((chat) => !chat.delegatedBy && !chat.channelId), needs: own.find((chat) => !chat.archived && chat.needs)?.needs }];
				} catch {
					// Its workspace is gone, so the bot cannot be talked to.
					return [];
				}
			});
		});
		registerCommandWithEvent(BotChannels.create, (event, input: BotInput, target?: string) => {
			trusted.assert(event);
			const workspace = target === undefined ? currentWorkspace() : resolveWorkspace(String(target));
			const bot = workspaceScope.run(workspace, () => createBot(input));
			changed(workspace.id);
			return bot;
		});
		registerCommandWithEvent(BotChannels.update, async (event, id: string, input: BotInput, change?: BotChange) => {
			trusted.assert(event);
			const current = listBots().find((item) => item.id === id);
			const workspace = resolveWorkspace(current?.workspace ?? DEFAULT_WORKSPACE);
			const bot = workspaceScope.run(workspace, () => updateBot(id, current && change ? mergeBot(current, input, change) : input));
			changed(workspace.id);
			if (bot.disabled && !current?.disabled) await bots.stopBot(id);
			for (const task of bot.tasks ?? []) if (task.disabled && !current?.tasks?.find((item) => item.id === task.id)?.disabled) bots.stopTask(task.id);
			return bot;
		});
		registerCommandWithEvent(BotChannels.remove, async (event, id: string) => {
			trusted.assert(event);
			await bots.stopBot(id);
			await bots.dropShells(id);
			await removeBot(id);
			changed(currentWorkspace().id);
		});
		registerCommandWithEvent(BotChannels.move, async (event, id: string, workspace: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error(phrase('botNotFound'));
			if (bots.atWork(id)) throw new Error(phrase('botWorkOpen'));
			const chats = bots.listSessions(id);
			bots.terminals.stopBot(id);
			await moveBot(id, String(workspace));
			listenBots();
			await Promise.all(chats.map((chat) => bots.moveSession(chat.id, String(workspace))));
			changed(currentWorkspace().id, String(workspace));
		});
		registerCommandWithEvent(BotChannels.copy, (event, id: string, workspace: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error(phrase('botNotFound'));
			copyBot(id, String(workspace));
			changed(currentWorkspace().id, String(workspace));
		});
		// With program, a terminal chat: it is written at once, so its list shows it.
		registerCommandWithEvent(BotChannels.start, (event, id: string, sessionId: string, program?: ChatProgram) => {
			trusted.assert(event);
			const workspace = currentWorkspace();
			const bot = workspaceBots(workspace.id).find((item) => item.id === id);
			if (!bot) throw new Error(phrase('botNotFound'));
			// A chat of its own still opens, so its settings can be reached; what is written there is refused.
			if (bot.disabled && program) throw new Error(phrase('botDisabled'));
			if (typeof sessionId !== 'string' || !isUuid(sessionId)) throw new Error('Invalid chat id.');
			if (program && !chatPrograms.some((name) => name === program)) throw new Error('Invalid terminal program.');
			pendingBots.set(sessionId, id);
			if (!program) return;
			const shells = new ShellDetector();
			startInfo(workspace.sessions, sessionId, { workspace: workspace.id, bot: id, program, ...(program === 'shell' ? { task: shells.name(shells.detect()) } : {}) });
			sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
		});
		registerCommandWithEvent(BotChannels.run, (event, id: string, task: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error(phrase('botNotFound'));
			bots.runTask(id, task, 'manual');
		});
		registerCommandWithEvent(BotChannels.pause, (event, id: string, paused: boolean, target: BotPauseTarget) => {
			trusted.assert(event);
			const workspace = currentWorkspace();
			const bot = workspaceBots(workspace.id).find((item) => item.id === id);
			if (!bot) throw new Error(phrase('botNotFound'));
			if (target && 'task' in target) {
				if (!bot.tasks?.some((task) => task.id === target.task)) throw new Error(phrase('botTaskGone'));
				pauseTask(id, target.task, paused === true);
				changed(workspace.id);
				return;
			}
			if (typeof target?.session !== 'string' || sessionBot(workspace.sessions, target.session)?.id !== id) throw new Error('Invalid chat id.');
			bots.pause(target.session, paused === true);
		});
		registerCommandWithEvent(BotChannels.hook, async (event, id: string, task: string) => {
			trusted.assert(event);
			const hook = workspaceBots(currentWorkspace().id)
				.find((bot) => bot.id === id)
				?.tasks?.find((item) => item.id === task)?.hook;
			const token = hook ? hookOpen(hook) : '';
			if (!token) throw new Error(phrase('hookNoAddress'));
			return { port: await serveHooks(hookRun), token };
		});
		registerCommandWithEvent(BotChannels.folder, async (event, own?: string) => {
			trusted.assert(event);
			const root = realpathSync(own || currentWorkspace().files);
			const window = BrowserWindow.fromWebContents(event.sender);
			const options = { defaultPath: root, properties: ['openDirectory' as const] };
			const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
			const picked = result.filePaths[0];
			if (result.canceled || !picked) return undefined;
			// A folder outside the one the bot works in cannot be watched, and triggerFolder says so.
			return path.relative(root, triggerFolder(root, picked));
		});
		registerCommandWithEvent(BotChannels.directory, async (event, root?: string) => {
			trusted.assert(event);
			const window = BrowserWindow.fromWebContents(event.sender);
			const options = { defaultPath: root || currentWorkspace().files, properties: ['openDirectory' as const, 'createDirectory' as const] };
			const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
			return result.canceled ? undefined : result.filePaths[0];
		});
		registerQueryWithEvent(BotChannels.sessions, (event, id?: string) => {
			trusted.assert(event);
			return bots.listSessions(id);
		});
		const memory = (id: string): MemoryService => {
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error(phrase('botNotFound'));
			return memoryFor(botMemory(currentWorkspace(), id), currentWorkspace());
		};
		registerCommandWithEvent(BotChannels.openMemory, async (event, id: string) => {
			trusted.assert(event);
			memory(id);
			const file = memoryPath(botMemory(currentWorkspace(), id));
			if (existsSync(file)) return shell.showItemInFolder(file);
			// Nothing remembered yet: the file does not exist, so open the folder it will be in.
			await mkdir(path.dirname(file), { recursive: true });
			const error = await shell.openPath(path.dirname(file));
			if (error) throw new Error(error);
		});
		registerQueryWithEvent(BotChannels.memories, (event, id: string) => {
			trusted.assert(event);
			return memory(id).list();
		});
		registerCommandWithEvent(BotChannels.forget, async (event, id: string, match: string) => {
			trusted.assert(event);
			await memory(id).forget(match);
		});
		registerQueryWithEvent(BotChannels.board, (event) => {
			trusted.assert(event);
			const workspace = currentWorkspace().id;
			return loadNotes()
				.filter((note) => note.workspace === workspace)
				.reverse();
		});
		registerCommandWithEvent(BotChannels.unpost, (event, id: string) => {
			trusted.assert(event);
			unpostNote(currentWorkspace().id, id);
		});
	}
}
