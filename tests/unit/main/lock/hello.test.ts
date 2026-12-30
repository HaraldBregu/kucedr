import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';
import { execFile } from 'node:child_process';

jest.mock('node:child_process', () => ({ execFile: jest.fn() }));
const execFileMock = execFile as jest.Mock;

const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
const setPlatform = (platform: string): void => {
	Object.defineProperty(process, 'platform', realPlatform ? { ...realPlatform, value: platform } : { value: platform });
};

let dataRoot: string;
let previousDataRoot: string | undefined;

interface LockModules {
	hello: typeof import('../../../../src/main/lock/hello');
	state: typeof import('../../../../src/main/lock/state');
}

function seedLock(hello: boolean): void {
	const settings = path.join(dataRoot, 'settings');
	mkdirSync(settings, { recursive: true });
	const salt = randomBytes(16).toString('base64');
	const hash = scryptSync('test-pass', Buffer.from(salt, 'base64'), 32).toString('base64');
	writeFileSync(
		path.join(settings, 'lock.json'),
		JSON.stringify({ enabled: true, salt, hash, touchId: false, hello, idleMinutes: 15 }),
		'utf8'
	);
}

function loadFresh(): LockModules {
	let modules: LockModules | undefined;
	jest.isolateModules(() => {
		modules = {
			hello: require('../../../../src/main/lock/hello'),
			state: require('../../../../src/main/lock/state'),
		};
	});
	if (!modules) throw new Error('Failed to load the lock modules.');
	return modules;
}

beforeEach(() => {
	dataRoot = mkdtempSync(path.join(os.tmpdir(), 'kucedr-lock-hello-'));
	previousDataRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = dataRoot;
	execFileMock.mockReset();
});

afterEach(() => {
	rmSync(dataRoot, { recursive: true, force: true });
	if (previousDataRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previousDataRoot;
	setPlatform('darwin');
});

afterAll(() => {
	if (realPlatform) Object.defineProperty(process, 'platform', realPlatform);
});

test('parses the PowerShell availability and verification result lines', () => {
	expect(require('../../../../src/main/lock/hello').parseAvailability('KUCEDR_AVAILABILITY=0\r\n')).toBe(0);
	expect(require('../../../../src/main/lock/hello').parseAvailability('no result')).toBe(-1);
	expect(require('../../../../src/main/lock/hello').parseVerification('KUCEDR_VERIFICATION=0')).toBe(0);
	expect(require('../../../../src/main/lock/hello').parseVerification('KUCEDR_VERIFICATION=6')).toBe(6);
});

test('reports Windows Hello unavailable off Windows without spawning PowerShell', async () => {
	setPlatform('darwin');
	const { hello } = loadFresh();
	await expect(hello.checkHelloAvailability()).resolves.toBe(false);
	expect(hello.helloAvailable()).toBe(false);
	expect(execFileMock).not.toHaveBeenCalled();
});

test('caches Windows Hello availability as available on Windows', async () => {
	setPlatform('win32');
	execFileMock.mockImplementation((_cmd: string, _args: string[], _opts: unknown, callback: (error: Error | null, stdout: string) => void) =>
		callback(null, `${dataRoot}\\KUCEDR_AVAILABILITY=0\r\n`)
	);
	const { hello } = loadFresh();
	await expect(hello.checkHelloAvailability()).resolves.toBe(true);
	expect(hello.helloAvailable()).toBe(true);
	expect(execFileMock).toHaveBeenCalledTimes(1);
});

test('unlocks with Windows Hello when the user verifies, and stays locked when they cancel', async () => {
	setPlatform('win32');
	seedLock(true);
	execFileMock.mockImplementation((_cmd: string, _args: string[], _opts: unknown, callback: (error: Error | null, stdout: string) => void) =>
		callback(null, 'KUCEDR_AVAILABILITY=0\r\n')
	);
	const { hello, state } = loadFresh();
	await hello.checkHelloAvailability();
	expect(state.getLock().helloAvailable).toBe(true);
	execFileMock.mockImplementation((_cmd: string, _args: string[], _opts: unknown, callback: (error: Error | null, stdout: string) => void) =>
		callback(null, 'KUCEDR_VERIFICATION=0\r\n')
	);
	expect(state.getLock().locked).toBe(true);
	await hello.unlockWithHello();
	expect(state.getLock().locked).toBe(false);

	const answer = (error: Error | null, stdout: string): void =>
		void execFileMock.mockImplementation((_cmd: string, _args: string[], _opts: unknown, callback: (error: Error | null, stdout: string) => void) =>
			callback(error, stdout)
		);
	answer(null, 'KUCEDR_AVAILABILITY=0\r\n');
	const { hello: later, state: laterState } = loadFresh();
	await later.checkHelloAvailability();
	expect(laterState.getLock()).toMatchObject({ locked: true, helloAvailable: true });
	execFileMock.mockClear();
	answer(null, 'KUCEDR_VERIFICATION=6\r\n');
	await later.unlockWithHello();
	answer(new Error('PowerShell failed.'), 'KUCEDR_VERIFICATION=0\r\n');
	await later.unlockWithHello();
	expect(execFileMock).toHaveBeenCalledTimes(2);
	expect(laterState.getLock().locked).toBe(true);
});

test('does not prompt when Windows Hello is not enabled for the lock', async () => {
	setPlatform('win32');
	seedLock(false);
	execFileMock.mockImplementation((_cmd: string, _args: string[], _opts: unknown, callback: (error: Error | null, stdout: string) => void) =>
		callback(null, 'KUCEDR_AVAILABILITY=0\r\n')
	);
	const { hello, state } = loadFresh();
	await hello.checkHelloAvailability();
	expect(state.getLock().locked).toBe(true);
	await hello.unlockWithHello();
	expect(state.getLock().locked).toBe(true);
	expect(execFileMock).toHaveBeenCalledTimes(1);
});