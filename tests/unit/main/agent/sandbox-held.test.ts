import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-held-')));
const home = path.join(root, 'home');
const data = path.join(root, 'data');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = data;
Object.defineProperty(process, 'resourcesPath', { value: path.join(root, 'resources'), configurable: true });

const mockRuntime = { on: false, resets: 0 };
const mockDelay = jest.fn();
const mockTerminate = jest.fn((child: EventEmitter) => child.emit('close'));

jest.mock('node:timers/promises', () => ({ setTimeout: (...args: unknown[]) => mockDelay(...args) }));
jest.mock('@anthropic-ai/sandbox-runtime', () => ({
	SandboxManager: {
		isSupportedPlatform: () => true,
		isSandboxingEnabled: () => mockRuntime.on,
		reset: async () => {
			mockRuntime.on = false;
			mockRuntime.resets += 1;
		},
		wrapWithSandboxArgv: async (command: string) => ({ argv: ['srt', command], env: {} }),
	},
	VENDORED_SRT_WIN_EXE: '/vendor/srt-win.exe',
	getDefaultWritePaths: () => [],
	resolveSrtWin: () => '/vendor/srt-win.exe',
}));
jest.mock('../../../../src/main/agent/execution/terminate', () => ({ terminateProcessTree: (child: EventEmitter) => mockTerminate(child) }));
jest.mock('../../../../src/main/agent/sandbox/share', () => ({ shareHelper: async () => undefined }));
jest.mock('../../../../src/main/agent/sandbox/close', () => ({ closeShared: async () => undefined }));
jest.mock('../../../../src/main/agent/sandbox/start', () => ({ start: async () => void (mockRuntime.on = true) }));
jest.mock('../../../../src/main/agent/sandbox/proxy', () => ({ openProxy: async () => ({ url: 'http://127.0.0.1:1', close: () => undefined }) }));

import type { ChildProcess } from 'node:child_process';
import { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { buildWorkspace } from '../../../../src/main/workspaces/build';
import { workspaceScope } from '../../../../src/main/workspaces/scope';

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const on = (value: string): void => void Object.defineProperty(process, 'platform', { ...platform, value });
const notes = buildWorkspace('notes', path.join(root, 'notes'), path.join(root, 'notes', 'files'));
const work = buildWorkspace('work', path.join(root, 'work'), path.join(root, 'work', 'files'));

let sandbox: ExecSandbox;
const wrap = (workspace: typeof notes, id: string, signal?: AbortSignal) =>
	workspaceScope.run(workspace, () => sandbox.wrap('dir', workspace.files, id, signal));
const running = async (workspace: typeof notes, id: string): Promise<ChildProcess & { exitCode: number | null }> => {
	await wrap(workspace, id);
	const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null });
	workspaceScope.run(workspace, () => sandbox.track(child as never));
	await new Promise((resolve) => setImmediate(resolve));
	return child as never;
};
const waits = async (times: number): Promise<void> => {
	while (mockDelay.mock.calls.length < times) await new Promise((resolve) => setImmediate(resolve));
};

beforeEach(() => {
	for (const folder of [home, notes.files, work.files]) fs.mkdirSync(folder, { recursive: true });
	Object.assign(mockRuntime, { on: false, resets: 0 });
	sandbox = new ExecSandbox();
	on('win32');
});
afterEach(() => {
	Object.defineProperty(process, 'platform', platform);
});
afterAll(() => {
	jest.restoreAllMocks();
	fs.rmSync(root, { recursive: true, force: true });
});

it('waits on Windows until the command of another folder has ended, instead of ending it', async () => {
	const child = await running(notes, 'one');
	const again: (() => void)[] = [];
	mockDelay.mockImplementation(() => new Promise<void>((resolve) => again.push(resolve)));
	const second = wrap(work, 'two');
	await waits(1);
	again.shift()!();
	await waits(2);
	expect(mockTerminate).not.toHaveBeenCalled();
	expect(mockRuntime.resets).toBe(0);

	child.exitCode = 0;
	again.shift()!();
	await expect(second).resolves.toMatchObject({ command: 'srt', args: ['dir'] });
	expect(mockTerminate).not.toHaveBeenCalled();
	expect(mockRuntime.resets).toBe(1);
});

it('says so on Windows when that command is still running after a minute', async () => {
	await running(notes, 'one');
	const start = Date.now();
	const clock = jest.spyOn(Date, 'now');
	mockDelay.mockImplementation(async () => void clock.mockReturnValue(start + 61_000));
	await expect(wrap(work, 'two')).rejects.toThrow('A command of another chat or folder is still running');
	expect(mockTerminate).not.toHaveBeenCalled();
	clock.mockRestore();
});

it('runs commands of one folder beside each other on Windows, and of any on other systems', async () => {
	await running(notes, 'one');
	await expect(wrap(notes, 'two')).resolves.toMatchObject({ commandId: 'two' });
	on('linux');
	await running(notes, 'three');
	await expect(wrap(work, 'four')).resolves.toMatchObject({ commandId: 'four' });
	expect(mockDelay).not.toHaveBeenCalled();
});
