import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow } from 'electron';
import type { RunSignal } from '../../../../src/main/agent/types';
import { pendingAnonymous } from '../../../../src/main/agent/session/session_pending_anonymous';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { botStore } from '../../../../src/main/bots/store';
import { channelRecord } from '../../../../src/main/channels/record';
import { running } from '../../../../src/main/channels/running';
import { eventListeners } from '../../../../src/main/events/state';
import { AgentIpc } from '../../../../src/main/ipc/agent';
import { CodingIpc } from '../../../../src/main/ipc/coding';
import { isLocked } from '../../../../src/main/lock/state';
import { mainWindows } from '../../../../src/main/mains';
import { setNotificationsEnabled } from '../../../../src/main/settings_store';
import { setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { AgentChannels } from '../../../../src/shared/ipc_channels_definitions';

jest.mock('../../../../src/main/lock/state', () => ({ isLocked: jest.fn(() => false) }));
jest.mock('electron', () => {
	const notices: { title: string; body: string }[] = [];
	const electron = jest.requireActual<{ app: object; BrowserWindow: object }>('../../../mocks/electron');
	return {
		...electron,
		app: { ...electron.app, name: 'Kucedr', setBadgeCount: jest.fn() },
		BrowserWindow: Object.assign(electron.BrowserWindow, { fromId: jest.fn(() => null) }),
		Notification: class {
			static notices = notices;
			static isSupported = (): boolean => true;
			constructor(readonly options: { title: string; body: string }) {}
			on = (_event: string, click: () => void): void => void Object.defineProperty(this.options, 'click', { value: click });
			show = (): void => void notices.push(this.options);
			close = (): void => void notices.splice(notices.indexOf(this.options), 1);
		},
	};
});

const SHOP = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';
const CHAT = '33333333-3333-4333-8333-333333333333';
const BOT = '44444444-4444-4444-8444-444444444444';
const PHONE = '55555555-5555-4555-8555-555555555555';
const TASK = '66666666-6666-4666-8666-666666666666';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
const { notices } = jest.requireMock<{ Notification: { notices: { title: string; body: string; click?: () => void }[] } }>('electron').Notification;
const eventBus = { sendTo: jest.fn(), broadcastToWindows: jest.fn() };
const showRoute = jest.fn();
let folder: string;
let ended: (signal: RunSignal) => void;

const signal = (change: Partial<RunSignal> = {}): RunSignal =>
	({ phase: 'finished', category: 'main', sessionId: CHAT, workspaceId: SHOP, stopReason: 'end_turn', text: 'Done.', ...change }) as RunSignal;
const notified = (workspaceId: string): void => {
	for (const heard of eventListeners)
		heard({ id: 'e', type: 'bot.notified', ts: '', source: 'bot/ada', schema: 1, payload: { bot: 'ada', name: 'Ada', session: BOT, workspaceId, message: 'The invoice is paid.' } } as never);
};
const taskEnded = (type: 'task.failed' | 'task.finished', id = TASK): void => {
	for (const heard of eventListeners) heard({ id: 'e', type, ts: '', source: `task/${id}`, schema: 1, payload: {} } as never);
};
const task = (change: Partial<TaskSchedule>): void =>
	setTaskState({ schedules: [{ id: TASK, name: 'Sort the mail', prompt: 'Sort it', toolsAllow: [], sessionIds: [], createdAt: '', updatedAt: '', workspaceId: SHOP, ...change } as TaskSchedule] });

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-notices-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	for (const name of ['shop', 'case']) mkdirSync(path.join(folder, name));
	writeWorkspaces([
		{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop') },
		{ id: CASE, name: 'Case', folder: path.join(folder, 'case'), sealed: true },
	]);
	botStore().set('bots', [{ id: 'ada', name: 'Ada', workspace: SHOP } as never]);
	pendingBots.set(BOT, 'ada');
	channelRecord('phone', (record) => {
		record.links = { '1': { name: 'Owner', since: '' } };
		record.chats = { [PHONE]: '1' };
	});
	setNotificationsEnabled(true);
	jest.mocked(isLocked).mockReturnValue(false);
	notices.length = 0;
	const chats = { listSessions: () => [CHAT, BOT, PHONE].map((id) => ({ id, title: `Title ${id[0]}` })) } as never as { onRun: typeof ended };
	new AgentIpc().register(
		{ logger: { info: jest.fn() } as never, agent: {} as never, bots: { terminals: {} } as never, chats: chats as never, windows: { has: () => true } as never, apps: { has: () => false } as never, showRoute },
		eventBus as never
	);
	ended = chats.onRun;
});

afterEach(() => {
	eventListeners.clear();
	pendingBots.clear();
	pendingAnonymous.clear();
	running.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

it('tells of an answer with the title of the chat and its workspace', () => {
	ended(signal());
	expect(notices).toEqual([{ title: 'Title 3 · Shop', body: 'Reply ready' }]);
});

it('only lists what a bot finished by itself, and tells when it failed, asks or was written to', () => {
	ended(signal({ sessionId: BOT }));
	expect(notices).toEqual([]);
	ended(signal({ sessionId: BOT, stopReason: 'error' }));
	expect(notices).toEqual([{ title: 'Title 4 · Shop', body: 'Reply failed' }]);
	ended(signal({ sessionId: BOT, phase: 'waiting', reason: 'question' } as Partial<RunSignal>));
	expect(notices).toEqual([{ title: 'Title 4 · Shop', body: 'Has a question' }]);
	ended(signal({ sessionId: BOT, windowId: 1 }));
	expect(notices).toEqual([{ title: 'Title 4 · Shop', body: 'Reply ready' }]);
});

it('tells of an answer to a phone only when it did not arrive there', () => {
	const post = jest.fn();
	ended(signal({ sessionId: PHONE }));
	expect(notices).toEqual([{ title: 'Title 5 · Shop', body: 'Reply ready' }]);
	running.set('phone', { state: 'ready', limit: 4000, attempt: 0, post });
	ended(signal({ sessionId: PHONE }));
	expect(post).toHaveBeenCalledWith({ type: 'send', conversation: '1', text: 'Done.' });
	expect(notices).toEqual([]);
	pendingBots.set(PHONE, 'ada');
	running.clear();
	ended(signal({ sessionId: PHONE }));
	expect(notices).toHaveLength(1);
});

it('names no chat of a locked app, a sealed case or an anonymous chat', () => {
	ended(signal({ workspaceId: CASE }));
	pendingAnonymous.add(BOT);
	ended(signal({ sessionId: BOT, windowId: 1 }));
	jest.mocked(isLocked).mockReturnValue(true);
	ended(signal({ sessionId: PHONE }));
	expect(notices.map(({ title }) => title)).toEqual(['Kucedr', 'Kucedr', 'Kucedr']);
});

it('shows what a bot asked to tell, and only that there is something in a locked app or a sealed case', () => {
	notified(SHOP);
	expect(notices).toEqual([{ title: 'Ada · Shop', body: 'The invoice is paid.' }]);
	notified(CASE);
	expect(notices).toEqual([{ title: 'Kucedr', body: 'A bot has something for you' }]);
	jest.mocked(isLocked).mockReturnValue(true);
	notified(SHOP);
	expect(notices).toEqual([{ title: 'Kucedr', body: 'A bot has something for you' }]);
});

describe('a background task', () => {
	const window = { id: 9, isDestroyed: () => false, show: jest.fn(), focus: jest.fn() } as unknown as BrowserWindow;

	beforeEach(() => {
		mainWindows.add(window);
		jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([window]);
	});
	afterEach(() => {
		mainWindows.delete(window);
		jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([]);
	});

	it('tells of its end once, by its name, and a click opens the chat of the run', () => {
		task({ sessionIds: [CHAT], runs: [{ sessionId: CHAT } as never] });
		const chat = path.join(resolveWorkspace(SHOP).sessions, CHAT);
		mkdirSync(chat, { recursive: true });
		writeFileSync(path.join(chat, 'info.json'), '{}');
		ended(signal({ category: 'task' }));
		expect(notices).toEqual([]);
		taskEnded('task.finished');
		expect(notices).toEqual([{ title: 'Sort the mail · Shop', body: 'Task finished' }]);
		notices[0].click!();
		expect(eventBus.sendTo).toHaveBeenCalledWith(9, AgentChannels.openSession, { sessionId: CHAT, workspaceId: SHOP });
		expect(showRoute).not.toHaveBeenCalled();
	});

	it('that failed before it had a chat is told too, and a click opens the page of the task', () => {
		task({ runs: [{ sessionId: CHAT } as never] });
		taskEnded('task.failed');
		expect(notices).toEqual([{ title: 'Sort the mail · Shop', body: 'Task failed' }]);
		notices[0].click!();
		expect(showRoute.mock.calls).toEqual([[`tasks/${TASK}`, SHOP]]);
		expect(eventBus.sendTo).not.toHaveBeenCalled();
	});

	it('of a workspace that is gone is told too, and nothing of a task that is gone', () => {
		task({ workspaceId: '77777777-7777-4777-8777-777777777777' });
		taskEnded('task.failed', CHAT);
		expect(notices).toEqual([]);
		taskEnded('task.failed');
		expect(notices).toEqual([{ title: 'Kucedr', body: 'Task failed' }]);
	});
});

it('tells of what a coding agent asks for, and a click opens Activity in the main window', () => {
	const sessions: { onApproval?: (approval: object) => void } = {};
	new CodingIpc().register({ coding: {}, sessions, windows: {}, appRegistry: {}, showRoute } as never, eventBus as never);
	sessions.onApproval!({ harness: 'Claude' });
	expect(notices).toEqual([{ title: 'Claude', body: 'Needs your approval' }]);
	notices[0].click!();
	expect(showRoute.mock.calls).toEqual([['activity']]);
});

it('reloads the chat lists of every window for a chat of a phone', () => {
	ended(signal({ sessionId: PHONE }));
	expect(eventBus.broadcastToWindows).toHaveBeenCalledWith(AgentChannels.sessionsChanged);
	eventBus.broadcastToWindows.mockClear();
	ended(signal());
	expect(eventBus.broadcastToWindows).not.toHaveBeenCalled();
});
