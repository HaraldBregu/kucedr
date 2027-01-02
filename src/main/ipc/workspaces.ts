import { BrowserWindow, dialog, shell } from 'electron';
import { existsSync } from 'node:fs';
import type { WorkspaceContents } from '../../shared/workspaces_types';
import { activate } from '../tasks/tasks_activate';
import { listSchedules } from '../tasks/tasks_list_schedules';
import { z } from 'zod';
import { AgentChannels, WorkspacesChannels } from '../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE, WORKSPACE_PRESETS, WORKSPACE_SHAPES } from '../../shared/workspaces_types';
import { ragJob } from '../agent/knowledge/rag/job';
import type { AppRegistry } from '../apps/app_registry';
import type { BotHarness } from '../bots/harness';
import { listenBots } from '../bots/listen';
import { workspaceBots } from '../bots/workspace';
import type { EveryChat } from '../chats';
import type { EventBus } from '../event_bus';
import { leaveCase } from '../memory/leave';
import { openFolder } from '../shared/open_folder';
import type { PtyManager } from '../terminal/manager';
import type { WindowContextManager } from '../window_context';
import { boundWorkspaces } from '../workspaces/bound';
import { createWorkspace } from '../workspaces/create';
import { excludeFolders } from '../workspaces/exclude';
import { exclusions } from '../workspaces/exclusions';
import { workspaceFolder } from '../workspaces/folder';
import { setWorkspaceImage } from '../workspaces/image';
import { setWorkspacePreset } from '../workspaces/preset';
import { setWorkspaceShape } from '../workspaces/shape';
import { listWorkspaces } from '../workspaces/list';
import { locateWorkspace } from '../workspaces/locate';
import { readWorkspaces } from '../workspaces/read';
import { renameWorkspace } from '../workspaces/rename';
import { removeWorkspace } from '../workspaces/remove';
import { setSealed } from '../workspaces/seal';
import { listCaptures } from '../case/captures';
import { checkChain, readCaseLog } from '../case/log';
import { exportBundle } from '../case/bundle';
import { checkBundle } from '../case/check';
import { setTimestampService, timestampLog, timestampService } from '../case/timestamp';
import path from 'node:path';
import { setWorkspaceRoute } from '../workspaces/route';
import { switchWorkspace } from '../workspaces/switch';
import { BROWSER_ROUTES } from '../../shared/browser';
import { resolveWorkspace } from '../workspaces/resolve';
import { workspaceScope } from '../workspaces/scope';
import { sealedWorkspace } from '../workspaces/sealed';
import { workspaceSessions } from '../workspaces/sessions';
import { withinWorkspace } from '../workspaces/within';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export interface WorkspacesIpcDeps {
	chats: EveryChat;
	bots: BotHarness;
	terminals: Pick<PtyManager, 'closeWorkspace'>;
	windows: WindowContextManager;
	apps: AppRegistry;
	openWindow?: (workspaceId: string) => void;
	onChanged?: () => void;
}

export class WorkspacesIpc implements IpcModule<WorkspacesIpcDeps> {
	readonly name = 'workspaces';

	register({ chats, bots, terminals, windows, apps, openWindow, onChanged }: WorkspacesIpcDeps, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		const identifier = z.string().max(64);
		const changed = (): void => trusted.broadcast(WorkspacesChannels.changed, undefined);
		const pick = async (
			window: BrowserWindow,
			options: Electron.OpenDialogOptions
		): Promise<string | undefined> => {
			const result = await dialog.showOpenDialog(window, options);
			return result.canceled ? undefined : result.filePaths[0];
		};
		chats.onActivity = changed;
		registerQueryWithEvent(WorkspacesChannels.list, (event) => {
			trusted.assert(event);
			const activity = chats.listActivity();
			const workspaces = listWorkspaces();
			const bound = boundWorkspaces.get(event.sender.id) ?? DEFAULT_WORKSPACE;
			const current = workspaces.some((workspace) => workspace.id === bound)
				? bound
				: DEFAULT_WORKSPACE;
			if (current !== bound) {
				boundWorkspaces.delete(event.sender.id);
				event.sender.send(WorkspacesChannels.changed);
			}
			return {
				current,
				workspaces: workspaces.map((workspace) => ({ ...workspace, ...activity[workspace.id] })),
			};
		});
		registerCommandWithEvent(WorkspacesChannels.select, (event, id) => {
			trusted.assert(event);
			switchWorkspace(event.sender, identifier.parse(id));
			onChanged?.();
		});
		const picked = new Map<number, string>();
		const relatives = z.array(z.string().max(4096)).max(1000);
		registerCommandWithEvent(WorkspacesChannels.pick, async (event) => {
			const folder = await pick(trusted.assert(event), {
				properties: ['openDirectory', 'createDirectory'],
			});
			if (!folder) return null;
			const real = workspaceFolder(folder);
			const { sender } = event;
			if (!picked.has(sender.id)) sender.once('destroyed', () => picked.delete(sender.id));
			picked.set(sender.id, real);
			return real;
		});
		registerCommandWithEvent(WorkspacesChannels.pickExcluded, async (event, id) => {
			const window = trusted.assert(event);
			const folder =
				id === undefined
					? picked.get(event.sender.id)
					: readWorkspaces().find((entry) => entry.id === identifier.parse(id))?.folder;
			if (!folder) throw new Error(phrase(id === undefined ? 'workspaceNotPicked' : 'excludedOwnFolder'));
			const result = await dialog.showOpenDialog(window, {
				defaultPath: folder,
				buttonLabel: phrase('excludedPick'),
				properties: ['openDirectory', 'multiSelections'],
			});
			return result.canceled ? [] : exclusions(folder, result.filePaths);
		});
		registerCommandWithEvent(WorkspacesChannels.create, (event, excluded) => {
			trusted.assert(event);
			const folder = picked.get(event.sender.id);
			if (!folder) throw new Error(phrase('workspaceNotPicked'));
			const record = createWorkspace(folder, relatives.parse(excluded));
			picked.delete(event.sender.id);
			changed();
			onChanged?.();
			return listWorkspaces().find((workspace) => workspace.id === record.id)!;
		});
		registerCommandWithEvent(WorkspacesChannels.setExcluded, (event, id, excluded) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			excludeFolders(workspaceId, relatives.parse(excluded));
			withinWorkspace(workspaceId, () => listSchedules().forEach(activate));
			listenBots();
			changed();
			trusted.broadcast(AgentChannels.workspaceChanged, { type: 'rename', path: '' });
		});
		registerCommandWithEvent(WorkspacesChannels.rename, (event, id, name) => {
			trusted.assert(event);
			renameWorkspace(identifier.parse(id), z.string().max(256).parse(name));
			changed();
			onChanged?.();
		});
		registerCommandWithEvent(WorkspacesChannels.locate, async (event, id) => {
			const workspaceId = identifier.parse(id);
			const folder = await pick(trusted.assert(event), { properties: ['openDirectory'] });
			if (!folder) return false;
			locateWorkspace(workspaceId, folder);
			withinWorkspace(workspaceId, () => listSchedules().forEach(activate));
			listenBots();
			changed();
			trusted.broadcast(AgentChannels.workspaceChanged, { type: 'rename', path: '' });
			return true;
		});
		registerCommandWithEvent(WorkspacesChannels.openWindow, (event, id) => {
			trusted.assert(event);
			if (!openWindow) throw new Error('Windows are unavailable.');
			openWindow(resolveWorkspace(identifier.parse(id)).id);
		});
		registerCommandWithEvent(WorkspacesChannels.pickImage, async (event, id) => {
			const workspaceId = identifier.parse(id);
			const file = await pick(trusted.assert(event), {
				properties: ['openFile'],
				filters: [{ name: phrase('images'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
			});
			if (!file) return false;
			setWorkspaceImage(workspaceId, file);
			changed();
			return true;
		});
		const contents = (workspaceId: string): WorkspaceContents => {
			const workspace = resolveWorkspace(workspaceId);
			return withinWorkspace(workspaceId, () => {
				const summaries = new Map(chats.listSessions().map((session) => [session.id, session]));
				return {
					chats: workspaceSessions(workspace.sessions, workspaceId).map((sessionId) => ({
						id: sessionId,
						title: summaries.get(sessionId)?.title ?? '',
						archived: summaries.get(sessionId)?.archived === true,
					})),
					tasks: listSchedules().map((schedule) => schedule.name),
					bots: workspaceBots(workspaceId).map((bot) => bot.name),
					browser: existsSync(workspace.browser),
					case: existsSync(sealedWorkspace(workspaceId).case ?? ''),
				};
			});
		};
		registerQueryWithEvent(WorkspacesChannels.contents, (event, id) => {
			trusted.assert(event);
			return contents(identifier.parse(id));
		});
		registerCommandWithEvent(WorkspacesChannels.reveal, async (event, id) => {
			trusted.assert(event);
			await openFolder(resolveWorkspace(identifier.parse(id)).files);
		});
		registerCommandWithEvent(WorkspacesChannels.remove, async (event, id, deleteChats) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			if (workspaceId === DEFAULT_WORKSPACE) throw new Error(phrase('personalKept'));
			const activity = chats.listActivity()[workspaceId];
			if (activity?.running || activity?.waiting || workspaceBots(workspaceId).some((bot) => bot.status))
				throw new Error(phrase('stopChats'));
			if (workspaceScope.run(sealedWorkspace(workspaceId), ragJob).running)
				throw new Error(phrase('deleteWhileIndexing'));
			for (const bot of workspaceBots(workspaceId)) {
				await bots.stopBot(bot.id, undefined, true);
				await withinWorkspace(workspaceId, () => bots.dropShells(bot.id));
			}
			await terminals.closeWorkspace(workspaceId);
			const { chats: kept } = contents(workspaceId);
			await withinWorkspace(workspaceId, () =>
				Promise.all(
					kept.map((chat) =>
						deleteChats === true
							? chats.deleteSession(chat.id)
							: chats.of(chat.id).moveSession(chat.id, DEFAULT_WORKSPACE)
					)
				)
			);
			const left = await removeWorkspace(workspaceId);
			changed();
			onChanged?.();
			return left;
		});
		registerCommandWithEvent(WorkspacesChannels.removeImage, (event, id) => {
			trusted.assert(event);
			setWorkspaceImage(identifier.parse(id));
			changed();
		});
		registerCommandWithEvent(WorkspacesChannels.setPreset, (event, id, preset) => {
			trusted.assert(event);
			setWorkspacePreset(identifier.parse(id), z.number().int().min(0).max(WORKSPACE_PRESETS - 1).parse(preset));
			changed();
		});
		registerCommandWithEvent(WorkspacesChannels.setShape, (event, id, shape) => {
			trusted.assert(event);
			setWorkspaceShape(identifier.parse(id), z.enum(WORKSPACE_SHAPES).parse(shape));
			changed();
		});
		registerCommandWithEvent(WorkspacesChannels.setRoute, (event, id, route) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			if (!listWorkspaces().some((workspace) => workspace.id === workspaceId)) throw new Error(phrase('workspaceNotFound'));
			setWorkspaceRoute(workspaceId, z.enum(BROWSER_ROUTES).parse(route));
			changed();
		});
		registerQueryWithEvent(WorkspacesChannels.caseInfo, (event, id) => {
			trusted.assert(event);
			const workspace = resolveWorkspace(identifier.parse(id));
			const log = readCaseLog(workspace);
			return { captures: listCaptures(workspace), log: { entries: log.length, ...checkChain(log) } };
		});
		// Only a file the case lists as a capture is opened, never a path the window names.
		registerCommandWithEvent(WorkspacesChannels.caseOpen, async (event, id, file) => {
			trusted.assert(event);
			const workspace = resolveWorkspace(identifier.parse(id));
			const capture = listCaptures(workspace).find((entry) => entry.file === z.string().max(512).parse(file));
			if (!capture) throw new Error(phrase('captureNotHere'));
			const failed = await shell.openPath(path.join(workspace.library, capture.file));
			if (failed) throw new Error(failed);
		});
		registerCommandWithEvent(WorkspacesChannels.caseExport, async (event, id) => {
			const window = trusted.assert(event);
			const workspaceId = identifier.parse(id);
			const workspace = resolveWorkspace(workspaceId);
			if (!workspace.case) throw new Error(phrase('exportSealedOnly'));
			const name = listWorkspaces().find((entry) => entry.id === workspaceId)?.name ?? phrase('case');
			const destination = await pick(window, { properties: ['openDirectory', 'createDirectory'], buttonLabel: phrase('exportHere') });
			return destination ? exportBundle(workspace, name, destination) : null;
		});
		registerCommandWithEvent(WorkspacesChannels.caseCheck, async (event) => {
			const window = trusted.assert(event);
			const directory = await pick(window, { properties: ['openDirectory'], buttonLabel: phrase('check') });
			return directory ? checkBundle(directory) : null;
		});
		registerQueryWithEvent(WorkspacesChannels.caseTimestampService, (event, id) => {
			trusted.assert(event);
			return timestampService(resolveWorkspace(identifier.parse(id)));
		});
		registerCommandWithEvent(WorkspacesChannels.caseTimestampServiceSet, (event, id, url) => {
			trusted.assert(event);
			setTimestampService(resolveWorkspace(identifier.parse(id)), z.string().trim().max(2048).parse(url));
		});
		// Sends only a digest, and only to the service the user chose for this case.
		registerCommandWithEvent(WorkspacesChannels.caseTimestamp, async (event, id) => {
			trusted.assert(event);
			const result = await timestampLog(resolveWorkspace(identifier.parse(id)));
			changed();
			return result;
		});
		registerCommandWithEvent(WorkspacesChannels.setSealed, async (event, id, sealed) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			const next = z.boolean().parse(sealed);
			const workspace = resolveWorkspace(workspaceId);
			if (!next && workspace.case) {
				const activity = chats.listActivity()[workspaceId];
				if (activity?.running || activity?.waiting || workspaceBots(workspaceId).some((bot) => bot.status))
					throw new Error(phrase('stopChats'));
				await leaveCase(workspace, resolveWorkspace(DEFAULT_WORKSPACE));
			}
			// A bot's terminal program holds the memory and the notes folder it was opened with, on the other side of the seal: it is
			// closed, and opened again it has those of this side.
			if (next !== Boolean(workspace.case))
				withinWorkspace(workspaceId, () => {
					for (const bot of workspaceBots(workspaceId)) bots.terminals.stopBot(bot.id);
				});
			setSealed(workspaceId, next);
			changed();
		});
	}
}
