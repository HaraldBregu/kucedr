import { app, BrowserWindow, Notification } from 'electron';
import type { RunSignal } from '../../../src/main/agent/types';
import { mainWindows } from '../../../src/main/mains';
import { notifyMessage } from '../../../src/main/notifications/message';
import { createNotifier } from '../../../src/main/notifications/notifier';
import { setNotificationsEnabled } from '../../../src/main/settings_store';

jest.mock('electron', () => {
	const { EventEmitter } = jest.requireActual<typeof import('node:events')>('node:events');
	class Notice extends EventEmitter {
		static shown: Notice[] = [];
		static isSupported = (): boolean => true;
		constructor(readonly options: { title: string; body: string }) {
			super();
		}
		show = (): void => void Notice.shown.push(this);
		close = (): void => void Notice.shown.splice(Notice.shown.indexOf(this), 1);
	}
	const electron = jest.requireActual<{ app: object; BrowserWindow: object }>('../../mocks/electron');
	return {
		...electron,
		app: { ...electron.app, name: 'Kucedr', setBadgeCount: jest.fn() },
		BrowserWindow: Object.assign(electron.BrowserWindow, { fromId: jest.fn() }),
		Notification: Notice,
	};
});

type Notice = { options: { title: string; body: string }; emit: (event: string) => void };
const shown = (Notification as unknown as { shown: Notice[] }).shown;
const open = jest.fn();
const beside = jest.fn((_window: BrowserWindow, _sessionId: string): boolean => false);
let enabled: boolean;
let windows: { id: number; focused: boolean; isFocused: () => boolean; show: jest.Mock; focus: jest.Mock; webContents: { id: number } }[];
let notifier: ReturnType<typeof createNotifier>;

const signal = (change: Partial<RunSignal> = {}): RunSignal =>
	({ phase: 'finished', category: 'main', sessionId: 'chat', workspaceId: 'default', stopReason: 'end_turn', ...change }) as RunSignal;
const lines = (): string[] => shown.map(({ options }) => options.body);
const focus = (id: number): void => {
	for (const window of windows) window.focused = window.id === id;
	const window = windows.find((entry) => entry.focused);
	for (const [name, listener] of jest.mocked(app.on).mock.calls as unknown as [string, (event: unknown, window: unknown) => void][])
		if (name === 'browser-window-focus' && window) listener({}, window);
};

beforeEach(() => {
	enabled = true;
	shown.length = 0;
	windows = [1, 2].map((id) => {
		const window = { id, focused: false, isFocused: () => window.focused, show: jest.fn(), focus: jest.fn(), webContents: { id: id * 10 } };
		mainWindows.add(window as never);
		return window;
	});
	jest.mocked(BrowserWindow.fromId).mockImplementation((id) => (windows.find((window) => window.id === id) ?? null) as never);
	jest.mocked(BrowserWindow.getAllWindows).mockImplementation(() => windows as never);
	jest.mocked(BrowserWindow.getFocusedWindow).mockImplementation(() => (windows.find((window) => window.focused) ?? null) as never);
	beside.mockReturnValue(false);
	notifier = createNotifier({ enabled: () => enabled, title: ({ sessionId }) => `Title of ${sessionId}`, line: (key) => key, open, resolve: (sessionId) => sessionId, beside });
});

it.each([
	['an answer', {}, 'ready'],
	['a failed answer', { stopReason: 'error' }, 'failed'],
	['an answer that took too long', { stopReason: 'timeout' }, 'failed'],
	['a question', { phase: 'waiting', reason: 'approval' }, 'approval'],
	['a task that ended', { category: 'task' }, 'taskFinished'],
	['a task that failed', { category: 'task', stopReason: 'error' }, 'taskFailed'],
])('tells of %s', (_name, change, line) => {
	notifier.run(signal(change as Partial<RunSignal>));
	expect(shown.map(({ options }) => options)).toEqual([{ title: 'Title of chat', body: line }]);
});

it.each([
	['a run the user stopped', { stopReason: 'cancelled' }],
	['a run that starts', { phase: 'started' }],
	['a task that waits', { category: 'task', phase: 'waiting', reason: 'approval' }],
	['the work of a subagent', { category: 'subagent' }],
])('says nothing of %s', (_name, change) => {
	notifier.run(signal(change as Partial<RunSignal>));
	expect(shown).toEqual([]);
});

it('says nothing while notifications are off', () => {
	enabled = false;
	notifier.run(signal());
	notifier.notice(signal(), 'Ada', 'Look here');
	expect(shown).toEqual([]);
	enabled = true;
	notifier.notice(signal(), 'Ada', 'Look here');
	expect(shown.map(({ options }) => options)).toEqual([{ title: 'Ada', body: 'Look here' }]);
});

it('says nothing of a chat the focused window shows, and does while something covers it or it is not focused', () => {
	notifier.view(1, 'chat', 'default');
	focus(1);
	notifier.run(signal());
	expect(shown).toEqual([]);
	notifier.run(signal({ sessionId: 'another' }));
	expect(lines()).toHaveLength(1);
	notifier.view(1, null, 'default');
	notifier.run(signal());
	expect(lines()).toHaveLength(2);
	notifier.view(1, 'chat', 'default');
	focus(2);
	notifier.run(signal());
	expect(lines()).toHaveLength(2);
});

it('counts a chat open in a split pane as seen', () => {
	notifier.view(1, 'chat', 'default');
	focus(1);
	beside.mockImplementation((window, sessionId) => window.id === 1 && sessionId === 'pane');
	notifier.run(signal({ sessionId: 'pane' }));
	expect(shown).toEqual([]);
	notifier.view(1, null, 'default');
	notifier.run(signal({ sessionId: 'pane' }));
	expect(shown).toHaveLength(1);
});

it('keeps one notice for a chat, counts the chats on the badge and takes a notice away once its chat is seen', () => {
	notifier.run(signal({ phase: 'waiting', reason: 'approval' } as Partial<RunSignal>));
	notifier.run(signal());
	expect(lines()).toEqual(['ready']);
	notifier.run(signal({ sessionId: 'other' }));
	expect(app.setBadgeCount).toHaveBeenLastCalledWith(2);
	notifier.view(1, 'chat', 'default');
	expect(shown).toHaveLength(2);
	focus(1);
	expect(shown.map(({ options }) => options.title)).toEqual(['Title of other']);
	expect(app.setBadgeCount).toHaveBeenLastCalledWith(1);
	notifier.clear('other');
	expect(shown).toEqual([]);
	expect(app.setBadgeCount).toHaveBeenLastCalledWith(0);
});

it('opens the chat of a clicked notice in the window it ran in, else in a main window', () => {
	notifier.run(signal({ windowId: 2 }));
	shown[0]!.emit('click');
	expect(open).toHaveBeenLastCalledWith(2, 'chat', 'default');
	expect(windows[1]!.show).toHaveBeenCalled();

	mainWindows.delete(windows[1] as never);
	notifier.view(1, 'x', 'default');
	notifier.view(2, 'y', 'default');
	notifier.run(signal({ sessionId: 'nobody', workspaceId: 'shop' }));
	shown.at(-1)!.emit('click');
	expect(open).toHaveBeenLastCalledWith(1, 'nobody', 'shop');

	open.mockClear();
	mainWindows.delete(windows[0] as never);
	shown.at(-1)!.emit('click');
	expect(open).not.toHaveBeenCalled();
	windows.push({ ...windows[0]!, id: 3 });
	mainWindows.add(windows[2] as never);
	shown.at(-1)!.emit('click');
	expect(open).toHaveBeenLastCalledWith(3, 'nobody', 'shop');

	open.mockClear();
	windows = [];
	shown.at(-1)!.emit('click');
	expect(open).not.toHaveBeenCalled();
});

it('tells of a task from another user only while notifications are on', () => {
	setNotificationsEnabled(false);
	notifyMessage('task', { bot: 'Ada' });
	expect(shown).toEqual([]);
	setNotificationsEnabled(true);
	notifyMessage('task', { bot: 'Ada' });
	expect(lines()).toHaveLength(1);
	expect(lines()[0]).not.toContain('{{');
});
