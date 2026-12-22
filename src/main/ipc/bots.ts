import { existsSync, realpathSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow, dialog, shell } from 'electron';
import type { BotInput } from '../../shared/bot';
import { AgentChannels, BotChannels } from '../../shared/ipc_channels_definitions';
import { terminalPrograms, type TerminalProgram } from '../../shared/terminal';
import { isUuid } from '../agent/session/session_is_uuid';
import { pendingBots } from '../agent/session/session_pending_bots';
import { startInfo } from '../agent/session/session_start_info';
import type { AppRegistry } from '../apps/app_registry';
import type { MemoryService } from '../../shared/memory_types';
import { botMemory } from '../bots/memory';
import { copyBot } from '../bots/copy';
import { createBot } from '../bots/create';
import { checkFolder } from '../bots/folder';
import type { BotHarness } from '../bots/harness';
import { listBots } from '../bots/list';
import { listenBots } from '../bots/listen';
import { dropMemory } from '../memory/drop';
import { memoryFor } from '../memory/for';
import { memoryPath } from '../memory/path';
import { moveBot } from '../bots/move';
import { removeBot } from '../bots/remove';
import { hookOpen } from '../tasks/tasks_hook_open';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { updateBot } from '../bots/update';
import { workspaceBots } from '../bots/workspace';
import { currentWorkspace } from '../workspaces/current';
import { resolveWorkspace } from '../workspaces/resolve';
import { workspaceScope } from '../workspaces/scope';
import { sendToWorkspace } from '../workspaces/send';
import { withinWorkspace } from '../workspaces/within';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import { TrustedRenderer } from './core/trusted';

export class BotsIpc {
	readonly name = 'bots';
	register({
		windows,
		apps,
		bots,
	}: {
		windows: WindowContextManager;
		apps: AppRegistry;
		bots: Pick<BotHarness, 'atWork' | 'listSessions' | 'moveSession' | 'runTask' | 'stopBot'>;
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
			return listBots().flatMap((bot) => {
				try {
					const workspace = resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE);
					const chats = workspaceScope.run(workspace, () => bots.listSessions(bot.id));
					return [{ bot, chats: chats.filter((chat) => !chat.delegatedBy) }];
				} catch {
					// Its workspace is gone, so the bot cannot be talked to.
					return [];
				}
			});
		});
		registerCommandWithEvent(BotChannels.create, (event, input: BotInput) => {
			trusted.assert(event);
			const bot = createBot(input);
			changed(currentWorkspace().id);
			return bot;
		});
		registerCommandWithEvent(BotChannels.update, (event, id: string, input: BotInput) => {
			trusted.assert(event);
			const workspace = resolveWorkspace(listBots().find((item) => item.id === id)?.workspace ?? DEFAULT_WORKSPACE);
			const bot = workspaceScope.run(workspace, () => updateBot(id, input));
			changed(workspace.id);
			return bot;
		});
		registerCommandWithEvent(BotChannels.remove, async (event, id: string) => {
			trusted.assert(event);
			await bots.stopBot(id);
			await removeBot(id);
			changed(currentWorkspace().id);
		});
		registerCommandWithEvent(BotChannels.move, async (event, id: string, workspace: string) => {
			trusted.assert(event);
			const bot = workspaceBots(currentWorkspace().id).find((item) => item.id === id);
			if (!bot) throw new Error('Bot not found.');
			if (bot.status || bots.atWork(id)) throw new Error('The bot is working. Move it when it is done.');
			const { folder } = bot;
			if (folder) withinWorkspace(String(workspace), () => checkFolder(folder));
			await bots.stopBot(id);
			await dropMemory(botMemory(currentWorkspace(), id).memory);
			const chats = bots.listSessions(id);
			moveBot(id, String(workspace));
			listenBots();
			await Promise.all(chats.map((chat) => bots.moveSession(chat.id, String(workspace))));
			changed(currentWorkspace().id, String(workspace));
		});
		registerCommandWithEvent(BotChannels.copy, (event, id: string, workspace: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error('Bot not found.');
			copyBot(id, String(workspace));
			changed(currentWorkspace().id, String(workspace));
		});
		// With program, a terminal chat of a bot that runs on a coding agent: it is written at once, so its list shows it.
		registerCommandWithEvent(BotChannels.start, (event, id: string, sessionId: string, program?: TerminalProgram) => {
			trusted.assert(event);
			const workspace = currentWorkspace();
			const bot = workspaceBots(workspace.id).find((item) => item.id === id);
			if (!bot) throw new Error('Bot not found.');
			if (typeof sessionId !== 'string' || !isUuid(sessionId)) throw new Error('Invalid chat id.');
			if (program && (!terminalPrograms.some((name) => name === program) || !bot.harness?.terminal))
				throw new Error('Invalid terminal program.');
			pendingBots.set(sessionId, id);
			if (!program) return;
			startInfo(workspace.sessions, sessionId, { workspace: workspace.id, bot: id, program });
			sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
		});
		registerCommandWithEvent(BotChannels.run, (event, id: string, task: string) => {
			trusted.assert(event);
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error('Bot not found.');
			bots.runTask(id, task, 'manual');
		});
		registerCommandWithEvent(BotChannels.hook, async (event, id: string, task: string) => {
			trusted.assert(event);
			const hook = workspaceBots(currentWorkspace().id)
				.find((bot) => bot.id === id)
				?.tasks?.find((item) => item.id === task)?.hook;
			const token = hook ? hookOpen(hook) : '';
			if (!token) throw new Error('This task has no address yet. Save the bot first.');
			return { port: await serveHooks(hookRun), token };
		});
		registerCommandWithEvent(BotChannels.folder, async (event) => {
			trusted.assert(event);
			const root = realpathSync(currentWorkspace().files);
			const window = BrowserWindow.fromWebContents(event.sender);
			const options = { defaultPath: root, properties: ['openDirectory' as const] };
			const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
			const picked = result.filePaths[0];
			if (result.canceled || !picked) return undefined;
			// A folder outside the workspace files cannot be watched, and triggerFolder says so.
			return path.relative(root, triggerFolder(root, picked));
		});
		registerCommandWithEvent(BotChannels.directory, async (event) => {
			trusted.assert(event);
			const window = BrowserWindow.fromWebContents(event.sender);
			const options = { defaultPath: currentWorkspace().files, properties: ['openDirectory' as const, 'createDirectory' as const] };
			const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
			return result.canceled ? undefined : result.filePaths[0];
		});
		registerQueryWithEvent(BotChannels.sessions, (event, id: string) => {
			trusted.assert(event);
			return bots.listSessions(id);
		});
		const memory = (id: string): MemoryService => {
			if (!workspaceBots(currentWorkspace().id).some((bot) => bot.id === id)) throw new Error('Bot not found.');
			return memoryFor(botMemory(currentWorkspace(), id));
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
	}
}
