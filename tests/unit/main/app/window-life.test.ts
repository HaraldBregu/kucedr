import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../src/main/window_events', () => ({ attachWindowHandlers: jest.fn() }));
jest.mock('../../../../src/main/translucency', () => ({ getPlatformTranslucencyOptions: () => ({}) }));
jest.mock('../../../../src/main/attach_route_navigation', () => ({ attachRouteNavigation: jest.fn() }));
jest.mock('../../../../src/main/workspaces/open', () => ({ openWorkspace: jest.fn() }));

import { paneTabs } from '../../../../src/main/agent/tools/web/browser/pane';
import { Main } from '../../../../src/main/create_window';
import { mainWindows } from '../../../../src/main/mains';
import { getLastWorkspace, getWindowBounds, getWindowMaximized, setLastWorkspace, setWindowBounds } from '../../../../src/main/settings_store';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { WindowChannels } from '../../../../src/shared/ipc_channels_definitions';

class Win extends EventEmitter {
	static next = 1;
	readonly id = Win.next++;
	gone = false;
	visible = false;
	maximized = false;
	size = { width: 1000, height: 700 };
	webContents = Object.assign(new EventEmitter(), { id: this.id, isLoading: () => false, send: jest.fn(), reload: jest.fn() });
	contentView = { removeChildView: jest.fn() };
	setBackgroundColor = jest.fn();
	setMenuBarVisibility = jest.fn();
	focus = jest.fn();
	restore = jest.fn();
	maximize = jest.fn();
	isDestroyed = () => this.gone;
	isVisible = () => this.visible;
	isMinimized = () => false;
	isFullScreen = () => false;
	isMaximized = () => this.maximized;
	getNormalBounds = () => this.size;
	show = () => void (this.visible = true);
	hide = () => void (this.visible = false);
	destroy = (): void => {
		this.gone = true;
		this.visible = false;
		this.emit('closed');
	};
	close = (): void => {
		let stopped = false;
		this.emit('close', { preventDefault: () => (stopped = true) });
		if (!stopped) this.destroy();
	};
}
const make = () => {
	const state = { isQuitting: false };
	const made: { win: Win; hash?: string }[] = [];
	const factory = {
		create: (_options: unknown, content?: { hash?: string }) => {
			const win = new Win();
			made.push({ win, hash: content?.hash });
			return win;
		},
		loadContent: jest.fn(),
	};
	return { state, made, factory, main: new Main(state as never, factory as never, { create: jest.fn() } as never) };
};

it('hides the main window when it is closed, and lets it go only when the app quits', () => {
	const { state, made, main } = make();
	main.openMain();
	const { win } = made[0];
	win.emit('ready-to-show');
	win.close();

	expect([win.gone, win.visible]).toEqual([false, false]);
	main.showOrCreate();
	expect([win.visible, made.length]).toEqual([true, 1]);
	state.isQuitting = true;
	win.close();
	expect(win.gone).toBe(true);
});

it('closes a second window for good', () => {
	const { made, main } = make();
	main.openMain();
	main.createAdditionalWindow();
	made[1].win.close();

	expect(made[1].win.gone).toBe(true);
	expect(main.getWindow()).toBe(made[0].win);
});

it('remembers the size a window had, not the one it fills the screen with', () => {
	setWindowBounds(1200, 800, false);
	const { made, main } = make();
	main.openMain();
	Object.assign(made[0].win, { maximized: true, size: { width: 910, height: 720 } });
	made[0].win.close();

	expect(getWindowBounds()).toEqual({ width: 910, height: 720 });
	expect(getWindowMaximized()).toBe(true);
	const later = make();
	later.main.openMain();
	later.made[0].win.emit('ready-to-show');
	expect(later.made[0].win.maximize).toHaveBeenCalledTimes(1);
	setWindowBounds(1200, 800, false);
});

it('opens the page of a notification at once, or after the start page when no window is open', () => {
	const { made, main } = make();
	main.showRoute('bots/one');
	expect(made.map(({ hash }) => hash)).toEqual(['start']);
	main.openMain();
	expect(made.map(({ hash }) => hash)).toEqual(['start', 'bots/one']);
	expect(made[0].win.gone).toBe(true);

	main.showRoute('tasks/two');
	expect(made).toHaveLength(2);
	expect(made[1].win.webContents.send).toHaveBeenCalledWith(WindowChannels.openRoute, 'tasks/two');
	main.openMain();
	expect(made).toHaveLength(2);
});

it('leaves no window with the chats open behind the start page', () => {
	const { made, main } = make();
	main.openMain();
	main.createAdditionalWindow();
	main.openStart();

	expect(made.map(({ win, hash }) => [hash, win.gone])).toEqual([['home', true], [undefined, true], ['start', false]]);
	main.createAdditionalWindow();
	expect(made).toHaveLength(3);
});

it('keeps the browser tabs a window showed when it goes for good', () => {
	const { state, made, main } = make();
	const show = (win: Win) => {
		const tab = { host: win as Win | undefined, view: { setVisible: jest.fn() } };
		paneTabs.set(`${win.id}`, tab as never);
		return tab;
	};
	try {
		main.openMain();
		main.createAdditionalWindow();
		const [first, second] = made.map(({ win }) => ({ win, tab: show(win) }));
		second.win.close();
		expect(second.win.contentView.removeChildView).toHaveBeenCalledWith(second.tab.view);
		expect(second.tab.view.setVisible).toHaveBeenCalledWith(false);
		expect([first.tab.host, second.tab.host]).toEqual([first.win, undefined]);

		first.win.close();
		expect(first.tab.host).toBe(first.win);
		main.openStart();
		expect(first.win.gone).toBe(true);
		expect(first.win.contentView.removeChildView).toHaveBeenCalledWith(first.tab.view);
		expect(first.tab.host).toBeUndefined();

		main.openMain();
		main.createAdditionalWindow();
		const last = made.at(-1)!.win;
		const tab = show(last);
		state.isQuitting = true;
		last.close();
		expect(tab.host).toBe(last);
	} finally {
		paneTabs.clear();
	}
});

it('counts the start window and every window with the chats as a main window', () => {
	const { made, main } = make();
	main.create();
	main.openMain();
	main.createAdditionalWindow();
	expect(made.map(({ hash }) => hash)).toEqual(['start', 'home', undefined]);
	expect(made.every(({ win }) => mainWindows.has(win as never))).toBe(true);
});

it('opens a page of a workspace in the window that shows it, or else takes the main window there', () => {
	const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-window-life-')));
	const data = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	const last = getLastWorkspace();
	try {
		const [shop, office] = ['shop', 'office'].map((name) => {
			fs.mkdirSync(path.join(folder, name));
			return createWorkspace(path.join(folder, name)).id;
		});
		const { made, main } = make();
		main.openMain();
		main.createAdditionalWindow(shop);
		const [first, second] = made.map(({ win }) => win.webContents);
		main.showRoute('settings/browser', shop);
		expect(second.send).toHaveBeenLastCalledWith(WindowChannels.openRoute, 'settings/browser');
		expect(first.send).not.toHaveBeenCalled();

		main.showRoute('settings/browser', office);
		expect(first.send).toHaveBeenLastCalledWith(WindowChannels.openRoute, 'settings/browser');
		expect(boundWorkspaces.get(first.id)).toBe(office);
		expect(boundWorkspaces.get(second.id)).toBe(shop);

		const later = make();
		later.main.showRoute('settings/browser', shop);
		expect(boundWorkspaces.get(later.made[0].win.id)).toBe(shop);
	} finally {
		boundWorkspaces.clear();
		setLastWorkspace(last);
		process.env.KUCEDR_E2E_DATA_ROOT = data;
		fs.rmSync(folder, { recursive: true, force: true });
	}
});

it('loads a crashed window again, but not again and again', () => {
	const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
	const { state, made, main } = make();
	main.openMain();
	const { webContents } = made[0].win;
	const crash = (reason = 'crashed') => webContents.emit('render-process-gone', {}, { reason });

	crash('clean-exit');
	expect(webContents.reload).not.toHaveBeenCalled();
	crash();
	crash();
	expect(webContents.reload).toHaveBeenCalledTimes(1);
	now.mockReturnValue(1_800_000_600_000);
	crash();
	expect(webContents.reload).toHaveBeenCalledTimes(2);
	now.mockReturnValue(1_800_001_200_000);
	state.isQuitting = true;
	crash();
	expect(webContents.reload).toHaveBeenCalledTimes(2);
	now.mockRestore();
});
