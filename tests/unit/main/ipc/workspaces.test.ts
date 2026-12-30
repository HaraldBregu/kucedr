import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import { paneTabs, paneWindows, type BrowserTab } from '../../../../src/main/agent/tools/web/browser/pane';
import { infoFile } from '../../../../src/main/agent/session/session_info_file';
import { loadNotes } from '../../../../src/main/bots/board/load';
import { saveNotes } from '../../../../src/main/bots/board/save';
import { botStore } from '../../../../src/main/bots/store';
import { saveTabs } from '../../../../src/main/browser/snapshot';
import { visit } from '../../../../src/main/browser/visit';
import { logCase } from '../../../../src/main/case/log';
import { board, emit } from '../../../../src/main/events';
import { readEvents } from '../../../../src/main/events/read';
import { WorkspacesIpc } from '../../../../src/main/ipc/workspaces';
import { memories } from '../../../../src/main/memory/all';
import { dropMemory } from '../../../../src/main/memory/drop';
import { memoryFor } from '../../../../src/main/memory/for';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { excludedFolders } from '../../../../src/main/workspaces/excluded';
import { workspacesFile } from '../../../../src/main/workspaces/file';
import { listWorkspaces } from '../../../../src/main/workspaces/list';
import { readWorkspaces } from '../../../../src/main/workspaces/read';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { setWorkspaceRoute, workspaceRoute } from '../../../../src/main/workspaces/route';
import { workspaceScope } from '../../../../src/main/workspaces/scope';
import { setSealed } from '../../../../src/main/workspaces/seal';
import { AgentChannels, WorkspacesChannels } from '../../../../src/shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '../../../../src/shared/workspaces_types';
import { appPage } from './page';

jest.mock('../../../../src/main/agent/knowledge/rag/worker?nodeWorker', () => jest.fn(), { virtual: true });

const CHAT = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
const frame = { ...appPage };
const send = jest.fn();
const sender = { id: 1, mainFrame: frame, once: jest.fn(), send };
const event = { sender, senderFrame: frame };
const window = { id: 1, webContents: sender, isDestroyed: () => false };
const chats = {
	onActivity: undefined as unknown,
	listActivity: jest.fn((): Record<string, { running: number; waiting: number }> => ({})),
	listSessions: jest.fn(() => [{ id: CHAT, title: 'Invoices', archived: false }]),
	deleteSession: jest.fn(async () => undefined),
	of: jest.fn(),
};
const moveSession = jest.fn(async () => undefined);
const clearData = jest.fn(async () => undefined);
const bots = { stopBot: jest.fn(async () => undefined), dropShells: jest.fn(async () => undefined) };
const terminals = { closeWorkspace: jest.fn(async () => undefined) };
let folder: string;
const at = (...names: string[]): string => path.join(folder, ...names);

const call = async <T>(channel: string, ...args: unknown[]): Promise<T> => {
	const result = (await jest.mocked(ipcMain.handle).mock.calls.find(([name]) => name === channel)![1](event as never, ...args)) as { success: boolean; data: T; error?: { message: string } };
	if (!result.success) throw new Error(result.error!.message);
	return result.data;
};
const pick = (...filePaths: string[]): void => void jest.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: filePaths.length === 0, filePaths });
const saveChat = (id: string, workspace: string): void => {
	const file = infoFile(resolveWorkspace(workspace).sessions, id);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify({ workspace }));
	writeFileSync(path.join(path.dirname(file), 'messages.json'), JSON.stringify([{ role: 'user', content: 'The case is about Rossi.' }]));
};

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-workspaces-ipc-')));
	process.env.KUCEDR_E2E_DATA_ROOT = at('data');
	for (const name of ['shop/private', 'shop/docs', 'other', 'partition']) mkdirSync(at(name), { recursive: true });
	botStore().set('bots', []);
	chats.of.mockReturnValue({ moveSession });
	jest.mocked(BrowserWindow.fromWebContents).mockReturnValue(window as never);
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([window] as never);
	jest.mocked(session.fromPartition).mockReturnValue({ clearData, storagePath: at('partition') } as never);
	new WorkspacesIpc().register(
		{ chats: chats as never, bots: bots as never, terminals, windows: { has: () => true } as never, apps: { has: () => false } as never },
		{} as never
	);
});

afterEach(async () => {
	for (const place of [...memories.keys()]) await dropMemory(place);
	boundWorkspaces.clear();
	jest.mocked(console.error).mockRestore();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

it('answers no page but the ones of the app', async () => {
	const { id } = createWorkspace(at('shop'));
	jest.mocked(BrowserWindow.fromWebContents).mockReturnValue(null);
	for (const [channel] of jest.mocked(ipcMain.handle).mock.calls) await expect(call(channel, id, true)).rejects.toThrow('Privileged IPC');
	expect(readWorkspaces()).toHaveLength(1);
});

it('makes a workspace only of the folder the user picked, with the folders to leave out', async () => {
	await expect(call(WorkspacesChannels.create, [])).rejects.toThrow();
	await expect(call(WorkspacesChannels.pickExcluded)).rejects.toThrow();
	pick(at('shop'));
	await expect(call(WorkspacesChannels.pick)).resolves.toBe(at('shop'));
	pick(at('shop', 'private'));
	await expect(call(WorkspacesChannels.pickExcluded)).resolves.toEqual(['private']);
	pick(at('other'));
	await expect(call(WorkspacesChannels.pickExcluded)).rejects.toThrow();
	const made = await call<WorkspaceInfo>(WorkspacesChannels.create, ['private']);
	expect(made).toMatchObject({ name: 'shop', folder: at('shop'), excluded: ['private'] });
	await call(WorkspacesChannels.remove, made.id, false);
	await expect(call(WorkspacesChannels.create, [])).rejects.toThrow();
	expect(readWorkspaces()).toEqual([]);
	pick();
	await expect(call(WorkspacesChannels.pick)).resolves.toBeNull();
});

it('changes the excluded folders of a workspace later and tells the windows to read its files again', async () => {
	const { id } = createWorkspace(at('shop'));
	await call(WorkspacesChannels.setExcluded, id, ['docs']);
	expect(excludedFolders(id)).toEqual([at('shop', 'docs')]);
	expect(send).toHaveBeenCalledWith(WorkspacesChannels.changed, undefined);
	expect(send).toHaveBeenCalledWith(AgentChannels.workspaceChanged, { type: 'rename', path: '' });
	send.mockClear();
	await expect(call(WorkspacesChannels.setExcluded, id, ['../other'])).rejects.toThrow();
	await expect(call(WorkspacesChannels.setExcluded, DEFAULT_WORKSPACE, ['x'])).rejects.toThrow();
	expect(excludedFolders(id)).toEqual([at('shop', 'docs')]);
	expect(send).not.toHaveBeenCalled();
});

it('tells the windows to read the files of the folder a workspace was located at', async () => {
	const { id } = createWorkspace(at('shop'));
	pick(at('other'));
	await expect(call(WorkspacesChannels.locate, id)).resolves.toBe(true);
	expect(readWorkspaces()).toMatchObject([{ id, folder: at('other') }]);
	expect(send).toHaveBeenCalledWith(AgentChannels.workspaceChanged, { type: 'rename', path: '' });
	send.mockClear();
	pick();
	await expect(call(WorkspacesChannels.locate, id)).resolves.toBe(false);
	expect(send).not.toHaveBeenCalled();
});

it('closes the terminals and the own browser window of a deleted workspace, and of no other', async () => {
	const { id } = createWorkspace(at('shop'));
	const other = createWorkspace(at('other'));
	const windows = [id, other.id].map((workspace) => {
		const close = jest.fn();
		paneWindows.set(workspace, { close } as never);
		return close;
	});
	try {
		await call(WorkspacesChannels.remove, id, false);
		expect(windows.map((close) => close.mock.calls.length)).toEqual([1, 0]);
		expect(terminals.closeWorkspace.mock.calls).toEqual([[id]]);
	} finally {
		paneWindows.clear();
	}
});

it('deletes a workspace without touching its folder and moves its chats to Personal', async () => {
	const { id } = createWorkspace(at('shop'));
	writeFileSync(at('shop', 'docs', 'work.txt'), 'mine');
	saveChat(CHAT, id);
	saveChat(OTHER, DEFAULT_WORKSPACE);
	botStore().set('bots', [{ id: 'ada', name: 'Ada', workspace: id }, { id: 'bob', name: 'Bob' }] as never);
	mkdirSync(resolveWorkspace(id).browser, { recursive: true });
	setWorkspaceRoute(id, 'tor');
	const settings = resolveWorkspace(id).settings;
	for (const name of [`permissions-${id}.json`, `chat-${id}.json`, 'permissions-other.json']) writeFileSync(path.join(settings, name), '{}');
	await expect(call(WorkspacesChannels.contents, id)).resolves.toEqual({ chats: [{ id: CHAT, title: 'Invoices', archived: false }], tasks: [], bots: ['Ada'], browser: true, case: false });
	await call(WorkspacesChannels.remove, id, false);
	expect(moveSession.mock.calls).toEqual([[CHAT, DEFAULT_WORKSPACE]]);
	expect(chats.deleteSession).not.toHaveBeenCalled();
	expect(clearData).toHaveBeenCalledTimes(1);
	expect(workspaceRoute(id)).toBe('direct');
	expect(readdirSync(settings).filter((name) => /^(permissions|chat)-/.test(name))).toEqual(['permissions-other.json']);
	expect(bots.stopBot).toHaveBeenCalledWith('ada', undefined, true);
	expect(botStore().get('bots').map((bot) => bot.id)).toEqual(['bob']);
	expect(readWorkspaces()).toEqual([]);
	expect(readdirSync(at('shop', 'docs'))).toEqual(['work.txt']);
	expect(existsSync(path.join(at('data'), 'browser', id))).toBe(false);
	expect(readdirSync(at('partition'))).toEqual(['kucedr-removed']);
});

it('deletes the tasks of a workspace with it and no other', async () => {
	const { id } = createWorkspace(at('shop'));
	const task = { prompt: 'x', toolsAllow: [], sessionIds: [], createdAt: '', updatedAt: '' };
	setTaskState({ schedules: [{ ...task, id: 'own', name: 'Orders', workspaceId: id }, { ...task, id: 'personal', name: 'Mail' }] as never });
	await expect(call(WorkspacesChannels.contents, id)).resolves.toMatchObject({ tasks: ['Orders'] });
	await call(WorkspacesChannels.remove, id, false);
	expect(getTaskState().schedules.map((schedule) => schedule.id)).toEqual(['personal']);
	setTaskState({ schedules: [] });
});

it('leaves no name, note or event of a deleted workspace behind', async () => {
	const { id } = createWorkspace(at('shop'));
	const other = createWorkspace(at('other'));
	const note = { from: 'main' as const, text: 'Look at it.', at: '2026-01-01T00:00:00.000Z', bots: [], chain: [], reads: {} };
	saveNotes([{ ...note, id: 'theirs', workspace: id }, { ...note, id: 'ours', workspace: other.id }]);
	for (const [source, workspaceId] of [['task/theirs', id], ['task/ours', other.id]]) {
		emit('task.started', source, { workspaceId });
		emit('task.finished', source, { workspaceId, name: source, durationMs: 1 });
	}
	await call(WorkspacesChannels.remove, id, false);
	for (const file of [workspacesFile(), `${workspacesFile()}.bak`]) {
		expect(readFileSync(file, 'utf8')).toContain(other.id);
		expect(readFileSync(file, 'utf8')).not.toContain(id);
	}
	expect(loadNotes().map((entry) => entry.id)).toEqual(['ours']);
	expect(readEvents().map((entry) => entry.source)).toEqual(['task/ours', 'task/ours']);
	expect([...board().keys()]).toEqual(['task/ours']);
});

it('is not undone by a visit or a tab list that still waits to be saved', async () => {
	const { id } = createWorkspace(at('shop'));
	const workspace = resolveWorkspace(id);
	const contents = {
		isDestroyed: () => false,
		close: jest.fn(),
		getURL: () => 'https://shop.example/',
		navigationHistory: { getAllEntries: () => [{ url: 'https://shop.example/', title: 'Shop' }], getActiveIndex: () => 0 },
	};
	jest.useFakeTimers({ advanceTimers: true, doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
	try {
		mkdirSync(workspace.browser, { recursive: true });
		paneTabs.set('tab', { id: 'tab', chat: CHAT, position: 0, order: 0, route: 'direct', workspace, view: { webContents: contents } } as unknown as BrowserTab);
		saveTabs();
		jest.advanceTimersByTime(5_000);
		expect(readdirSync(workspace.browser)).toContain('tabs.json');
		workspaceScope.run(workspace, () => visit('https://shop.example/'));
		await call(WorkspacesChannels.remove, id, false);
		saveTabs();
		jest.advanceTimersByTime(120_000);
		expect(paneTabs.size).toBe(0);
		expect(existsSync(workspace.browser)).toBe(false);
	} finally {
		paneTabs.clear();
		jest.useRealTimers();
	}
});

it('deletes the chats of a workspace only when asked to', async () => {
	const { id } = createWorkspace(at('shop'));
	saveChat(CHAT, id);
	await call(WorkspacesChannels.remove, id, 'yes');
	expect(chats.deleteSession).not.toHaveBeenCalled();
	const again = createWorkspace(at('shop'));
	saveChat(CHAT, again.id);
	saveChat(OTHER, DEFAULT_WORKSPACE);
	await call(WorkspacesChannels.remove, again.id, true);
	expect(chats.deleteSession.mock.calls).toEqual([[CHAT]]);
	expect(moveSession).toHaveBeenCalledTimes(1);
});

it('keeps Personal, and a workspace something still works in', async () => {
	const { id } = createWorkspace(at('shop'));
	saveChat(CHAT, DEFAULT_WORKSPACE);
	await expect(call(WorkspacesChannels.remove, DEFAULT_WORKSPACE, true)).rejects.toThrow();
	expect(chats.deleteSession).not.toHaveBeenCalled();
	chats.listActivity.mockReturnValueOnce({ [id]: { running: 0, waiting: 1 } });
	await expect(call(WorkspacesChannels.remove, id, true)).rejects.toThrow();
	botStore().set('bots', [{ id: 'ada', name: 'Ada', workspace: id, status: { session: CHAT, kind: 'task', task: 'x', since: '' } }] as never);
	await expect(call(WorkspacesChannels.remove, id, true)).rejects.toThrow();
	expect(readWorkspaces()).toHaveLength(1);
	expect(bots.stopBot).not.toHaveBeenCalled();
});

it('deletes what a workspace kept as a sealed case, also after it was unsealed', async () => {
	const { id } = createWorkspace(at('shop'));
	setSealed(id, true);
	const sealed = resolveWorkspace(id);
	logCase('note', { text: 'seen' }, sealed);
	mkdirSync(sealed.memory, { recursive: true });
	writeFileSync(path.join(sealed.memory, 'MEMORY.md'), '- Rossi\n');
	setSealed(id, false);
	await expect(call(WorkspacesChannels.contents, id)).resolves.toMatchObject({ case: true });
	await call(WorkspacesChannels.remove, id, false);
	expect(existsSync(sealed.case!)).toBe(false);
	expect(existsSync(at('shop', 'docs'))).toBe(true);
});

it('learns nothing said in a sealed case once it is unsealed', async () => {
	const { id } = createWorkspace(at('shop'));
	await call(WorkspacesChannels.setSealed, id, true);
	expect(resolveWorkspace(id).case).toBeDefined();
	saveChat(CHAT, id);
	const shared = memoryFor(resolveWorkspace(DEFAULT_WORKSPACE));
	const disregard = jest.spyOn(shared, 'disregard');
	chats.listActivity.mockReturnValueOnce({ [id]: { running: 1, waiting: 0 } });
	await expect(call(WorkspacesChannels.setSealed, id, false)).rejects.toThrow();
	expect(resolveWorkspace(id).case).toBeDefined();
	await call(WorkspacesChannels.setSealed, id, false);
	expect(disregard).toHaveBeenCalledWith([{ id: CHAT, messages: [expect.objectContaining({ content: 'The case is about Rossi.' })] }]);
	expect(resolveWorkspace(id).case).toBeUndefined();
	await expect(call(WorkspacesChannels.setSealed, DEFAULT_WORKSPACE, true)).rejects.toThrow();
});

it('takes no value the window makes up', async () => {
	const { id } = createWorkspace(at('shop'));
	const before = readWorkspaces();
	for (const [channel, ...args] of [
		[WorkspacesChannels.setRoute, id, 'elsewhere'],
		[WorkspacesChannels.setRoute, '99999999-9999-4999-8999-999999999999', 'tor'],
		[WorkspacesChannels.setPreset, id, 10_000],
		[WorkspacesChannels.setShape, id, 'star'],
		[WorkspacesChannels.setSealed, id, 'yes'],
		[WorkspacesChannels.rename, id, 'x'.repeat(257)],
		[WorkspacesChannels.setExcluded, id, 'docs'],
		[WorkspacesChannels.select, '../shop'],
		[WorkspacesChannels.caseExport, id],
	] as [string, ...unknown[]][])
		await expect(call(channel, ...args)).rejects.toThrow();
	expect(readWorkspaces()).toEqual(before);
	expect(listWorkspaces().find((workspace) => workspace.id === id)!.route).toBe('direct');
	expect(dialog.showOpenDialog).not.toHaveBeenCalled();
});

it('opens a capture only by the name the case lists it under', async () => {
	const { id } = createWorkspace(at('shop'));
	setSealed(id, true);
	const { library } = resolveWorkspace(id);
	mkdirSync(library, { recursive: true });
	writeFileSync(path.join(library, 'page.png'), 'png');
	writeFileSync(path.join(library, 'page.png.json'), JSON.stringify({ id: 'c1', time: '2026-12-30T10:00:00.000Z' }));
	writeFileSync(path.join(library, 'other.png'), 'png');
	await call(WorkspacesChannels.caseOpen, id, 'page.png');
	expect(shell.openPath).toHaveBeenCalledWith(path.join(library, 'page.png'));
	for (const file of ['other.png', '../library/page.png', path.join(library, 'page.png'), '../../../settings/workspaces.json'])
		await expect(call(WorkspacesChannels.caseOpen, id, file)).rejects.toThrow();
	expect(shell.openPath).toHaveBeenCalledTimes(1);
	await expect(call(WorkspacesChannels.caseInfo, id)).resolves.toMatchObject({ captures: [{ file: 'page.png' }], log: { ok: true, entries: 0 } });
});

it('shows a window whose workspace was deleted in another one the Personal one', async () => {
	boundWorkspaces.set(1, '99999999-9999-4999-8999-999999999999');
	const { current, workspaces } = await call<{ current: string; workspaces: WorkspaceInfo[] }>(WorkspacesChannels.list);
	expect(current).toBe(DEFAULT_WORKSPACE);
	expect(workspaces).toHaveLength(listWorkspaces().length);
	expect(boundWorkspaces.has(1)).toBe(false);
	expect(send).toHaveBeenCalledWith(WorkspacesChannels.changed);
});
