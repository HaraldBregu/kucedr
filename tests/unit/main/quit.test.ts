import { EventEmitter } from 'node:events';

const mockApp = Object.assign(new EventEmitter(), {
	getAppPath: () => process.cwd(),
	quit: jest.fn(),
	relaunch: jest.fn(),
	dock: { hide: jest.fn(), show: jest.fn() },
});
let mockWindows: ReturnType<typeof createWindow>[] = [];
const mockAnswer = jest.fn();
const mockBlocker = { start: jest.fn(() => 1), stop: jest.fn(), isStarted: jest.fn(() => true) };
jest.mock('electron', () => ({
	...jest.requireActual('../../mocks/electron'),
	app: mockApp,
	BrowserWindow: { getAllWindows: () => mockWindows },
	dialog: { showMessageBox: (...args: unknown[]) => mockAnswer(...args) },
	powerSaveBlocker: mockBlocker,
}));

import type { BotStatus } from '../../../src/shared/bot';
import { AppState } from '../../../src/main/app_state';
import { guardQuit } from '../../../src/main/bots/guard';
import { botLoops } from '../../../src/main/bots/loops';
import { setupAppLifecycle } from '../../../src/main/lifecycle';
import { restart } from '../../../src/main/privacy/restart';
import { quitHold } from '../../../src/main/quit/held';
import { whenQuitting } from '../../../src/main/quit/when';

const [background, stop, cancel] = [0, 1, 2];
const platform = process.platform;

function createWindow() {
	let visible = true;
	return {
		isVisible: () => visible,
		isMinimized: () => false,
		isFullScreen: () => false,
		isDestroyed: () => false,
		restore: jest.fn(),
		show: jest.fn(() => void (visible = true)),
		hide: jest.fn(() => void (visible = false)),
		once: jest.fn(),
	};
}

const setup = ({ unfinished = 0, bots = 0 } = {}) => {
	const work = { unfinished, busy: unfinished > 0 };
	const state = new AppState();
	const harness = { busy: false, stopHeld: jest.fn() };
	const voice = { stopAll: jest.fn(async () => undefined) };
	const closing = jest.fn();
	if (bots) botLoops.set('bot', Array.from({ length: bots }, () => ({}) as BotStatus));
	setupAppLifecycle(state);
	whenQuitting(closing);
	guardQuit(state, harness, { unfinished: () => work.unfinished, busy: () => work.busy }, voice as never, () => mockWindows[0] as never);
	return { work, state, harness, voice, closing };
};
const quit = (): boolean => {
	const event = { defaultPrevented: false, preventDefault: () => void (event.defaultPrevented = true) };
	mockApp.emit('before-quit', event);
	return !event.defaultPrevented;
};
const answer = (response: number): void => void mockAnswer.mockResolvedValue({ response });
const settle = (): Promise<void> => jest.advanceTimersByTimeAsync(0).then(() => undefined);

beforeEach(() => {
	jest.useFakeTimers();
	Object.defineProperty(process, 'platform', { value: 'linux' });
	mockApp.removeAllListeners();
	mockWindows = [createWindow()];
	botLoops.clear();
	Object.assign(quitHold, { held: false, reopen: false });
	mockBlocker.start.mockReturnValue(1);
	mockBlocker.isStarted.mockReturnValue(true);
});
afterEach(() => {
	jest.useRealTimers();
	Object.defineProperty(process, 'platform', { value: platform });
});

it('quits at once when nothing is at work', () => {
	const { state, closing } = setup();

	expect(quit()).toBe(true);

	expect(mockAnswer).not.toHaveBeenCalled();
	expect(state.isQuitting).toBe(true);
	expect(closing).toHaveBeenCalledTimes(1);
});

it('asks before it stops work, counts all of it and stays open when the user cancels', async () => {
	const { state, harness, closing } = setup({ unfinished: 2, bots: 3 });
	answer(cancel);

	expect(quit()).toBe(false);
	expect(quit()).toBe(false);
	await settle();

	expect(mockAnswer).toHaveBeenCalledTimes(1);
	expect(mockAnswer.mock.calls[0].at(-1)).toMatchObject({ message: expect.stringContaining('5'), cancelId: cancel });
	expect(state.isQuitting).toBe(false);
	expect(closing).not.toHaveBeenCalled();
	expect(harness.stopHeld).not.toHaveBeenCalled();
	expect(mockApp.quit).not.toHaveBeenCalled();
	expect(mockWindows[0].hide).not.toHaveBeenCalled();

	quit();
	expect(mockAnswer).toHaveBeenCalledTimes(2);
});

it('stops the bots and quits when the user says so, whatever starts meanwhile', async () => {
	const { work, state, harness, closing } = setup({ unfinished: 1 });
	answer(stop);
	quit();
	await settle();

	expect(harness.stopHeld).toHaveBeenCalledTimes(1);
	expect(mockApp.quit).toHaveBeenCalledTimes(1);
	work.unfinished = 4;
	expect(quit()).toBe(true);
	expect(quit()).toBe(true);
	expect(mockAnswer).toHaveBeenCalledTimes(1);
	expect(state.isQuitting).toBe(true);
	expect(closing).toHaveBeenCalledTimes(1);
});

it('works on without a window and quits when all of it is done', async () => {
	const { work, voice, harness } = setup({ unfinished: 1 });
	answer(background);
	quit();
	await settle();

	expect(mockWindows[0].hide).toHaveBeenCalled();
	expect(voice.stopAll).toHaveBeenCalled();
	expect(harness.stopHeld).not.toHaveBeenCalled();
	await jest.advanceTimersByTimeAsync(60_000);
	expect(mockApp.quit).not.toHaveBeenCalled();

	work.unfinished = 0;
	work.busy = false;
	harness.busy = true;
	await jest.advanceTimersByTimeAsync(20_000);
	expect(mockApp.quit).not.toHaveBeenCalled();

	harness.busy = false;
	await jest.advanceTimersByTimeAsync(5_000);
	work.unfinished = 1;
	await jest.advanceTimersByTimeAsync(5_000);
	work.unfinished = 0;
	await jest.advanceTimersByTimeAsync(5_000);
	expect(mockApp.quit).not.toHaveBeenCalled();
	await jest.advanceTimersByTimeAsync(5_000);
	expect(mockApp.quit).toHaveBeenCalledTimes(1);
	expect(quit()).toBe(true);
	await jest.advanceTimersByTimeAsync(60_000);
	expect(mockApp.quit).toHaveBeenCalledTimes(1);
});

it('stays open when the user brings a window back', async () => {
	const { work } = setup({ unfinished: 1 });
	answer(background);
	quit();
	await settle();

	mockWindows[0].show();
	await jest.advanceTimersByTimeAsync(5_000);
	work.unfinished = 0;
	await jest.advanceTimersByTimeAsync(60_000);

	expect(mockApp.quit).not.toHaveBeenCalled();
	expect(quit()).toBe(true);
});

it('starts again after a restart only when the user lets the quit go on', async () => {
	setup({ unfinished: 1 });
	answer(cancel);
	restart();
	quit();
	await settle();
	expect(quitHold.reopen).toBe(false);

	answer(stop);
	restart();
	quit();
	await settle();
	expect(quitHold.reopen).toBe(true);
});

it('keeps running without windows until the user quits', () => {
	const { state } = setup();

	mockApp.emit('window-all-closed');
	expect(mockApp.quit).not.toHaveBeenCalled();

	state.setQuitting();
	mockApp.emit('window-all-closed');
	expect(mockApp.quit).toHaveBeenCalledTimes(1);
});
