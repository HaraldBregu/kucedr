import { app, BrowserWindow, Notification } from 'electron';
import type { RunSignal } from '../agent/types';
import { transientContents } from '../workspaces/transient';
import { notificationLine } from './line';

export function createNotifier(deps: {
	enabled: () => boolean;
	title: (signal: RunSignal) => string;
	line: (key: string) => string;
	open: (windowId: number, sessionId: string, workspaceId: string) => void;
	resolve: (sessionId: string, workspaceId: string) => string;
	// Whether a window has the chat open in a split pane, beside the one it tells.
	beside: (window: BrowserWindow, sessionId: string) => boolean;
}): {
	run: (signal: RunSignal) => void;
	notice: (signal: Pick<RunSignal, 'sessionId' | 'workspaceId' | 'windowId'>, title: string, body: string) => void;
	view: (windowId: number, sessionId: string | null, workspaceId: string) => void;
	clear: (sessionId: string) => void;
} {
	const views = new Map<number, { sessionId: string | null; workspaceId: string }>();
	const shown = new Map<string, Notification>();
	const clear = (sessionId: string): void => {
		shown.get(sessionId)?.close();
		if (shown.delete(sessionId)) app.setBadgeCount(shown.size);
	};
	// Whether a window shows the chat; it tells none while something covers its chats.
	const shows = (window: BrowserWindow, sessionId: string): boolean => {
		const view = views.get(window.id);
		return Boolean(view?.sessionId && (deps.resolve(view.sessionId, view.workspaceId) === sessionId || deps.beside(window, sessionId)));
	};
	const look = (window: BrowserWindow): void => {
		for (const sessionId of [...shown.keys()]) if (shows(window, sessionId)) clear(sessionId);
	};
	app.on('browser-window-focus', (_event, window) => look(window));
	// Tells of a chat unless a focused window shows it, in place of what it told before.
	const pop = (signal: Pick<RunSignal, 'sessionId' | 'workspaceId' | 'windowId'>, title: string, body: string): void => {
		const focused = BrowserWindow.getFocusedWindow();
		if (focused && views.get(focused.id)?.workspaceId === signal.workspaceId && shows(focused, signal.sessionId)) return;
		shown.get(signal.sessionId)?.close();
		const notification = new Notification({ title, body });
		// ponytail: a click does nothing when every window is closed; reopen through the window factory if that matters
		notification.on('click', () => {
			const main = (window: BrowserWindow | null): boolean =>
				window !== null && !transientContents.has(window.webContents.id);
			const window =
				BrowserWindow.fromId(signal.windowId ?? -1) ??
				BrowserWindow.fromId([...views.keys()].findLast((id) => main(BrowserWindow.fromId(id))) ?? -1) ??
				BrowserWindow.getAllWindows().find(main);
			if (!window) return;
			window.show();
			window.focus();
			deps.open(window.id, signal.sessionId, signal.workspaceId);
		});
		shown.set(signal.sessionId, notification);
		app.setBadgeCount(shown.size);
		notification.show();
	};
	return {
		clear,
		view(windowId, sessionId, workspaceId) {
			views.set(windowId, { sessionId, workspaceId });
			const window = BrowserWindow.fromId(windowId);
			if (window?.isFocused()) look(window);
		},
		run(signal) {
			const line = notificationLine(signal);
			if (!line || !deps.enabled()) return;
			pop(signal, deps.title(signal), deps.line(line));
		},
		// What a bot asked to tell the user.
		notice(signal, title, body) {
			if (deps.enabled()) pop(signal, title, body);
		},
	};
}
