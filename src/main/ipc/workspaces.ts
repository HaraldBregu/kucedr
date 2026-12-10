import { BrowserWindow, dialog, shell } from 'electron';
import { existsSync } from 'node:fs';
import type { WorkspaceContents } from '../../shared/workspaces_types';
import { listSchedules } from '../tasks/tasks_list_schedules';
import { z } from 'zod';
import { AppChannels, WorkspacesChannels } from '../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE, WORKSPACE_PRESETS } from '../../shared/workspaces_types';
import type { Agent } from '../agent/agent';
import type { AppRegistry } from '../apps/app_registry';
import type { EventBus } from '../event_bus';
import type { WindowContextManager } from '../window_context';
import { boundWorkspaces } from '../workspaces/bound';
import { createWorkspace } from '../workspaces/create';
import { setWorkspaceImage } from '../workspaces/image';
import { setWorkspacePreset } from '../workspaces/preset';
import { listWorkspaces } from '../workspaces/list';
import { locateWorkspace } from '../workspaces/locate';
import { renameWorkspace } from '../workspaces/rename';
import { removeWorkspace } from '../workspaces/remove';
import { setSealed } from '../workspaces/seal';
import { listPersonas } from '../personas/list';
import { setPersona } from '../personas/set';
import { exportPersona } from '../personas/export';
import { installPersona } from '../personas/install';
import { reviewPersona } from '../personas/review';
import { listCaptures } from '../case/captures';
import { checkChain, readCaseLog } from '../case/log';
import { exportBundle } from '../case/bundle';
import { checkBundle } from '../case/check';
import { setTimestampService, timestampLog, timestampService } from '../case/timestamp';
import { caseServices, setCaseService } from '../case/services';
import path from 'node:path';
import { setWorkspaceRoute } from '../workspaces/route';
import { switchWorkspace } from '../workspaces/switch';
import { BROWSER_ROUTES } from '../../shared/browser';
import { resolveWorkspace } from '../workspaces/resolve';
import { workspaceSessions } from '../workspaces/sessions';
import { withinWorkspace } from '../workspaces/within';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

export interface WorkspacesIpcDeps {
	agent: Agent;
	windows: WindowContextManager;
	apps: AppRegistry;
	openWindow?: (workspaceId: string) => void;
	onChanged?: () => void;
}

export class WorkspacesIpc implements IpcModule<WorkspacesIpcDeps> {
	readonly name = 'workspaces';

	register({ agent, windows, apps, openWindow, onChanged }: WorkspacesIpcDeps, eventBus: EventBus): void {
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
		let reviewing: string | undefined;
		agent.onActivity = changed;
		registerQueryWithEvent(WorkspacesChannels.list, (event) => {
			trusted.assert(event);
			const activity = agent.listActivity();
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
			eventBus.emit('theme:changed', {});
			onChanged?.();
		});
		registerCommandWithEvent(WorkspacesChannels.create, async (event) => {
			const folder = await pick(trusted.assert(event), {
				properties: ['openDirectory', 'createDirectory'],
			});
			if (!folder) return null;
			const record = createWorkspace(folder);
			changed();
			onChanged?.();
			return { id: record.id, name: record.name, folder: record.folder, missing: false };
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
			changed();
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
				filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
			});
			if (!file) return false;
			setWorkspaceImage(workspaceId, file);
			changed();
			return true;
		});
		const contents = (workspaceId: string): WorkspaceContents => {
			const workspace = resolveWorkspace(workspaceId);
			return withinWorkspace(workspaceId, () => {
				const summaries = new Map(agent.listSessions('all').map((session) => [session.id, session]));
				return {
					chats: workspaceSessions(workspace.sessions, workspaceId).map((sessionId) => ({
						id: sessionId,
						title: summaries.get(sessionId)?.title ?? '',
						archived: summaries.get(sessionId)?.archived === true,
					})),
					tasks: listSchedules().map((schedule) => schedule.name),
					browser: existsSync(workspace.browser),
				};
			});
		};
		registerQueryWithEvent(WorkspacesChannels.contents, (event, id) => {
			trusted.assert(event);
			return contents(identifier.parse(id));
		});
		registerCommandWithEvent(WorkspacesChannels.reveal, async (event, id) => {
			trusted.assert(event);
			const error = await shell.openPath(resolveWorkspace(identifier.parse(id)).files);
			if (error) throw new Error(error);
		});
		registerCommandWithEvent(WorkspacesChannels.remove, async (event, id, deleteChats) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			if (workspaceId === DEFAULT_WORKSPACE) throw new Error('The Personal workspace cannot be deleted.');
			const activity = agent.listActivity()[workspaceId];
			if (activity?.running || activity?.waiting)
				throw new Error('Stop the chats running in this workspace first.');
			const { chats } = contents(workspaceId);
			await withinWorkspace(workspaceId, () =>
				Promise.all(
					chats.map((chat) =>
						deleteChats === true
							? agent.deleteSession(chat.id)
							: agent.moveSession(chat.id, DEFAULT_WORKSPACE)
					)
				)
			);
			await removeWorkspace(workspaceId);
			changed();
			onChanged?.();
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
		registerCommandWithEvent(WorkspacesChannels.setRoute, (event, id, route) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			if (!listWorkspaces().some((workspace) => workspace.id === workspaceId)) throw new Error('Workspace not found.');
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
			if (!capture) throw new Error('That capture is not in this case.');
			const failed = await shell.openPath(path.join(workspace.library, capture.file));
			if (failed) throw new Error(failed);
		});
		registerCommandWithEvent(WorkspacesChannels.caseExport, async (event, id) => {
			const window = trusted.assert(event);
			const workspaceId = identifier.parse(id);
			const workspace = resolveWorkspace(workspaceId);
			if (!workspace.case) throw new Error('Only a sealed case has evidence to export.');
			const name = listWorkspaces().find((entry) => entry.id === workspaceId)?.name ?? 'Case';
			const destination = await pick(window, { properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Export here' });
			return destination ? exportBundle(workspace, name, destination) : null;
		});
		registerCommandWithEvent(WorkspacesChannels.caseCheck, async (event) => {
			const window = trusted.assert(event);
			const directory = await pick(window, { properties: ['openDirectory'], buttonLabel: 'Check' });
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
		registerQueryWithEvent(WorkspacesChannels.caseServices, (event, id) => {
			trusted.assert(event);
			return caseServices(resolveWorkspace(identifier.parse(id)));
		});
		registerCommandWithEvent(WorkspacesChannels.caseServiceSet, (event, id, kind, service, key) => {
			trusted.assert(event);
			setCaseService(
				resolveWorkspace(identifier.parse(id)),
				z.enum(['screening', 'scanning']).parse(kind),
				z.string().max(32).parse(service),
				z.string().trim().max(512).parse(key)
			);
		});
		registerCommandWithEvent(WorkspacesChannels.setSealed, (event, id, sealed) => {
			trusted.assert(event);
			setSealed(identifier.parse(id), z.boolean().parse(sealed));
			changed();
		});
		registerQueryWithEvent(WorkspacesChannels.personas, (event, id) => {
			trusted.assert(event);
			return listPersonas(identifier.parse(id));
		});
		registerCommandWithEvent(WorkspacesChannels.setPersona, (event, id, name, hash) => {
			trusted.assert(event);
			const workspaceId = identifier.parse(id);
			if (!listWorkspaces().some((workspace) => workspace.id === workspaceId)) throw new Error('Workspace not found.');
			setPersona(workspaceId, z.string().max(64).nullable().parse(name), z.string().max(64).optional().parse(hash));
			eventBus.broadcast(AppChannels.modelsChanged);
			eventBus.emit('theme:changed', {});
			changed();
			onChanged?.();
		});
		registerCommandWithEvent(WorkspacesChannels.exportPersona, async (event, name) => {
			const window = trusted.assert(event);
			const persona = z.string().max(64).parse(name);
			const result = await dialog.showSaveDialog(window, {
				defaultPath: persona,
				buttonLabel: 'Export',
				properties: ['createDirectory'],
			});
			if (result.canceled || !result.filePath) return false;
			exportPersona(persona, result.filePath);
			return true;
		});
		registerCommandWithEvent(WorkspacesChannels.reviewPersona, async (event) => {
			const window = trusted.assert(event);
			reviewing = undefined;
			const folder = await pick(window, { properties: ['openDirectory'], buttonLabel: 'Review' });
			if (!folder) return null;
			const review = reviewPersona(folder);
			reviewing = folder;
			return review;
		});
		registerCommandWithEvent(WorkspacesChannels.importPersona, (event, hash, overwrite) => {
			trusted.assert(event);
			if (!reviewing) throw new Error('Review a persona folder first.');
			const name = installPersona(reviewing, z.string().max(64).parse(hash), z.boolean().parse(overwrite));
			reviewing = undefined;
			changed();
			return name;
		});
	}
}
