import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockApp = Object.assign(new EventEmitter(), { getAppPath: () => process.cwd(), isPackaged: false });
const mockPower = Object.assign(new EventEmitter(), { getSystemIdleTime: jest.fn(() => 0) });
const mockFocused = jest.fn();
const mockExecFile = jest.fn();
const mockTouch = { canPromptTouchID: jest.fn(() => false), promptTouchID: jest.fn() };
jest.mock('electron', () => ({
	...jest.requireActual('../../../mocks/electron'),
	app: mockApp,
	powerMonitor: mockPower,
	systemPreferences: mockTouch,
	BrowserWindow: { getFocusedWindow: () => mockFocused() },
}));
jest.mock('node:child_process', () => ({
	...jest.requireActual('node:child_process'),
	execFile: (...args: unknown[]) => mockExecFile(...args),
}));
jest.mock('../../../../src/main/lock/available', () => ({ resetAvailable: () => true }));
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

type Lock = typeof import('../../../../src/main/lock/state') &
	typeof import('../../../../src/main/lock/idle') &
	typeof import('../../../../src/main/lock/reset') &
	typeof import('../../../../src/main/lock/touch') &
	typeof import('../../../../src/main/lock/verify') &
	typeof import('../../../../src/main/lock/hello') &
	typeof import('../../../../src/main/browser/passwords');

const platform = process.platform;
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;
const file = (): string => path.join(data, 'settings', 'lock.json');
const start = (...more: string[]): Lock => {
	const app = {};
	jest.isolateModules(() => {
		for (const name of ['state', 'idle', ...more]) Object.assign(app, jest.requireActual<object>(`../../../../src/main/lock/${name}`));
	});
	return app as Lock;
};

beforeEach(() => {
	data = mkdtempSync(path.join(tmpdir(), 'kucedr-lock-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	Object.defineProperty(process, 'platform', { value: 'linux' });
	mockTouch.canPromptTouchID.mockReturnValue(false);
	mockPower.getSystemIdleTime.mockReturnValue(0);
	mockFocused.mockReturnValue({});
	jest.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') });
});
afterEach(() => {
	jest.useRealTimers();
	mockApp.removeAllListeners();
	mockPower.removeAllListeners();
	Object.defineProperty(process, 'platform', { value: platform });
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	rmSync(data, { recursive: true, force: true });
});

it('starts locked once a passphrase is set and never writes it down', () => {
	const first = start();
	expect(first.getLock()).toMatchObject({ enabled: false, locked: false });
	first.setLock({ enabled: true, passphrase: 'open sesame' });
	expect(readFileSync(file(), 'utf8')).not.toContain('open sesame');

	const next = start();
	expect(next.isLocked()).toBe(true);
	expect(() => next.unlock('open sesam')).toThrow('passphrase');
	expect(next.isLocked()).toBe(true);
	expect(next.unlock('open sesame')).toMatchObject({ enabled: true, locked: false });
});

it('waits half a minute after five wrong passphrases, also for the right one', () => {
	start().setLock({ enabled: true, passphrase: 'open sesame' });
	const app = start();

	for (let attempt = 1; attempt <= 5; attempt++) expect(() => app.unlock('wrong')).toThrow();
	expect(() => app.unlock('open sesame')).toThrow('30');
	jest.advanceTimersByTime(29_000);
	expect(() => app.unlock('open sesame')).toThrow();
	expect(app.isLocked()).toBe(true);
	jest.advanceTimersByTime(1_000);

	expect(app.unlock('open sesame').locked).toBe(false);
});

it('asks for the passphrase before the lock gets weaker, not before it gets stronger', () => {
	const app = start();
	app.setLock({ enabled: true, passphrase: 'open sesame', idleMinutes: 15 });

	expect(() => app.setLock({ enabled: false })).toThrow();
	expect(() => app.setLock({ enabled: true, passphrase: 'other words' })).toThrow();
	expect(() => app.setLock({ enabled: true, idleMinutes: 0 })).toThrow();
	expect(app.setLock({ enabled: true, idleMinutes: 5 }).idleMinutes).toBe(5);
	expect(() => app.setLock({ enabled: true, idleMinutes: 15, current: 'wrong' })).toThrow();
	expect(app.getLock()).toMatchObject({ enabled: true, idleMinutes: 5 });

	app.setLock({ enabled: true, passphrase: 'other words', current: 'open sesame' });
	app.lock();
	expect(() => app.unlock('open sesame')).toThrow();
	app.unlock('other words');
	expect(app.setLock({ enabled: false, current: 'other words' }).enabled).toBe(false);
	expect(start().isLocked()).toBe(false);
});

it('changes nothing while it is locked and refuses settings it does not know', () => {
	const app = start();
	expect(() => app.setLock({ enabled: true })).toThrow();
	expect(() => app.setLock({ enabled: true, passphrase: 'abc' })).toThrow();
	expect(() => app.setLock({ enabled: true, passphrase: 'open sesame', idleMinutes: 7 })).toThrow('Invalid');
	expect(() => app.setLock({ enabled: 'yes' } as never)).toThrow('Invalid');
	expect(app.getLock().enabled).toBe(false);

	app.setLock({ enabled: true, passphrase: 'open sesame' });
	app.lock();
	expect(() => app.setLock({ enabled: false, current: 'open sesame' })).toThrow();
	expect(start().isLocked()).toBe(true);
});

it.each(['{"enabled":true', '{"enabled":true}', '{"enabled":true,"salt":"eA=="}', '{"enabled":true,"hash":"eA=="}', 'null'])('does not lock the user out with a damaged file: %s', (content) => {
	mkdirSync(path.dirname(file()), { recursive: true });
	writeFileSync(file(), content);

	expect(start().isLocked()).toBe(false);
});

it('locks when nobody used the computer for the chosen time, when it sleeps and with its screen', () => {
	const app = start();
	const heard = jest.fn();
	app.setLock({ enabled: true, passphrase: 'open sesame', idleMinutes: 5 });
	app.watchIdle();
	app.lockChanged.on('change', heard);

	mockPower.getSystemIdleTime.mockReturnValue(299);
	jest.advanceTimersByTime(30_000);
	expect(app.isLocked()).toBe(false);
	mockPower.getSystemIdleTime.mockReturnValue(300);
	jest.advanceTimersByTime(30_000);
	expect(app.isLocked()).toBe(true);
	expect(heard.mock.calls).toEqual([[expect.objectContaining({ locked: true })]]);

	for (const event of ['suspend', 'lock-screen']) {
		app.unlock('open sesame');
		mockPower.emit(event);
		expect(app.isLocked()).toBe(true);
	}
});

it('does not lock by itself when the user chose never', () => {
	const app = start();
	app.setLock({ enabled: true, passphrase: 'open sesame', idleMinutes: 0 });
	app.watchIdle();
	mockPower.getSystemIdleTime.mockReturnValue(100_000);
	jest.advanceTimersByTime(60_000);
	expect(app.isLocked()).toBe(false);
});

it('locks when the user works in other apps for the chosen time', () => {
	const app = start();
	app.setLock({ enabled: true, passphrase: 'open sesame', idleMinutes: 5 });
	app.watchIdle();
	jest.advanceTimersByTime(10 * 60_000);
	expect(app.isLocked()).toBe(false);

	mockApp.emit('browser-window-blur');
	mockFocused.mockReturnValue(null);
	jest.advanceTimersByTime(4 * 60_000);
	expect(app.isLocked()).toBe(false);
	jest.advanceTimersByTime(60_000);
	expect(app.isLocked()).toBe(true);
});

it('takes the lock off for the owner of the computer only', async () => {
	start().setLock({ enabled: true, passphrase: 'open sesame' });
	const app = start('reset');
	mockExecFile.mockImplementationOnce((_command, _args, _options, done) => done(new Error('refused')));
	expect(await app.resetLock()).toMatchObject({ enabled: true, locked: true });
	expect(mockExecFile.mock.calls.map(([command, args]) => [command, args])).toEqual([['/usr/bin/pkexec', ['/bin/true']]]);

	mockExecFile.mockImplementationOnce((_command, _args, _options, done) => done(null));
	expect(await app.resetLock()).toMatchObject({ enabled: false, locked: false });
	await app.resetLock();
	expect(mockExecFile).toHaveBeenCalledTimes(2);
	expect(start().isLocked()).toBe(false);
	expect(JSON.parse(readFileSync(file(), 'utf8'))).toMatchObject({ salt: '', hash: '' });
});

it('opens with a finger only where the user allowed it', async () => {
	Object.defineProperty(process, 'platform', { value: 'darwin' });
	mockTouch.canPromptTouchID.mockReturnValue(true);
	const app = start('touch');
	app.setLock({ enabled: true, passphrase: 'open sesame' });
	app.lock();
	expect((await app.unlockWithTouchId()).locked).toBe(true);
	expect(mockTouch.promptTouchID).not.toHaveBeenCalled();

	app.unlock('open sesame');
	app.setLock({ enabled: true, touchId: true });
	app.lock();
	mockTouch.promptTouchID.mockRejectedValueOnce(new Error('cancelled'));
	expect((await app.unlockWithTouchId()).locked).toBe(true);
	mockTouch.promptTouchID.mockResolvedValueOnce(undefined);
	expect((await app.unlockWithTouchId()).locked).toBe(false);
});

it('asks who is there before a saved password is shown, once a minute', async () => {
	const app = start('verify');
	expect(app.userCheck()).toBe('none');
	await expect(app.verifyUser()).rejects.toThrow();
	expect(app.userVerified()).toBe(false);

	app.setLock({ enabled: true, passphrase: 'open sesame' });
	expect(app.userCheck()).toBe('passphrase');
	await expect(app.verifyUser('wrong')).rejects.toThrow();
	expect(app.userVerified()).toBe(false);
	await app.verifyUser('open sesame');
	jest.advanceTimersByTime(59_000);
	expect(app.userVerified()).toBe(true);
	jest.advanceTimersByTime(1_000);
	expect(app.userVerified()).toBe(false);
});

it('shows a saved password after a finger or Windows Hello said yes, not after a no', async () => {
	Object.defineProperty(process, 'platform', { value: 'darwin' });
	mockTouch.canPromptTouchID.mockReturnValue(true);
	const mac = start('verify');
	expect(mac.userCheck()).toBe('touchId');
	mockTouch.promptTouchID.mockRejectedValueOnce(new Error('cancelled'));
	await expect(mac.verifyUser()).rejects.toThrow();
	expect(mac.userVerified()).toBe(false);
	mockTouch.promptTouchID.mockResolvedValueOnce(undefined);
	await mac.verifyUser();
	expect(mac.userVerified()).toBe(true);

	Object.defineProperty(process, 'platform', { value: 'win32' });
	const says = (line: string): void => void mockExecFile.mockImplementationOnce((_command, _args, _options, done) => done(null, line));
	const windows = start('verify', 'hello');
	says('KUCEDR_AVAILABILITY=0');
	await windows.checkHelloAvailability();
	expect(windows.userCheck()).toBe('hello');
	says('KUCEDR_VERIFICATION=6');
	await expect(windows.verifyUser()).rejects.toThrow();
	expect(windows.userVerified()).toBe(false);
	says('KUCEDR_VERIFICATION=0');
	await windows.verifyUser();
	expect(windows.userVerified()).toBe(true);
});

it('asks for the primary password when there is one, and again once the saved passwords locked', async () => {
	Object.defineProperty(process, 'platform', { value: 'darwin' });
	mockTouch.canPromptTouchID.mockReturnValue(true);
	const app = start('verify', '../browser/passwords');
	app.setPrimary('', 'primary words', false);
	app.lockPasswords();
	expect(app.userCheck()).toBe('primary');
	await expect(app.verifyUser('wrong')).rejects.toThrow();
	expect(app.userVerified()).toBe(false);
	await app.verifyUser('primary words');
	expect(app.userVerified()).toBe(true);
	app.lockPasswords();
	expect(app.userVerified()).toBe(false);
	expect(mockTouch.promptTouchID).not.toHaveBeenCalled();

	app.setPrimary('primary words', 'primary words', true);
	app.lockPasswords();
	expect(app.userCheck()).toBe('touchId');
	mockTouch.promptTouchID.mockResolvedValueOnce(undefined);
	await app.verifyUser();
	expect(app.primaryState().locked).toBe(false);
});
