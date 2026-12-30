import { EventEmitter } from 'node:events';

jest.mock('../../../../src/main/window_events', () => ({ attachWindowHandlers: jest.fn() }));
jest.mock('../../../../src/main/translucency', () => ({ getPlatformTranslucencyOptions: () => ({}) }));
jest.mock('../../../../src/main/attach_route_navigation', () => ({ attachRouteNavigation: jest.fn() }));

import { Main } from '../../../../src/main/create_window';
import { getWindowBounds, getWindowMaximized, setWindowBounds } from '../../../../src/main/settings_store';
import { WindowChannels } from '../../../../src/shared/ipc_channels_definitions';

class Win extends EventEmitter {
	static next = 1;
	readonly id = Win.next++;
	gone = false;
	visible = false;
	maximized = false;
	size = { width: 1000, height: 700 };
	webContents = Object.assign(new EventEmitter(), { id: this.id, isLoading: () => false, send: jest.fn(), reload: jest.fn() });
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
