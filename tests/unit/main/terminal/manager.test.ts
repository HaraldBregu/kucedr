import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { WebContents } from 'electron';
import type { IDisposable, IPty } from 'node-pty';
import type { AgentsDaemon } from '../../../../src/main/daemon/client';
import type { LoggerService } from '../../../../src/main/shared';
import { runners } from '../../../../src/main/tasks/tasks_hook_state';
import type { BotAdopt } from '../../../../src/main/terminal/adopt';
import type { BotLaunch } from '../../../../src/main/terminal/bot';
import type { EnvironmentManager } from '../../../../src/main/terminal/environment';
import { PtyManager } from '../../../../src/main/terminal/manager';
import type { ShellDetector } from '../../../../src/main/terminal/shell';
import { userDataLocation } from '../../../../src/main/shared/user_data_location';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { workspaceScope } from '../../../../src/main/workspaces/scope';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { TerminalChannels } from '../../../../src/shared/ipc_channels_definitions';

jest.mock('@xterm/xterm', () => ({ __esModule: true, default: jest.requireActual('@xterm/xterm') }));
jest.mock('../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['sk-stored-key'] }));
jest.mock('../../../../src/main/coding/agents/installed', () => ({ installed: (name: string) => `/bin/${name}` }));

interface PtyHarness {
	readonly process: IPty;
	readonly write: jest.Mock;
	readonly resize: jest.Mock;
	readonly kill: jest.Mock;
	emitData(data: string): void;
	emitExit(exitCode: number, signal?: number): void;
}

function createPtyHarness(): PtyHarness {
	const dataListeners = new Set<(data: string) => void>();
	const exitListeners = new Set<(event: { exitCode: number; signal?: number }) => void>();
	const subscribe = <T>(listeners: Set<T>, listener: T): IDisposable => {
		listeners.add(listener);
		return { dispose: () => listeners.delete(listener) };
	};
	const write = jest.fn();
	const resize = jest.fn();
	const kill = jest.fn();
	const process = {
		pid: 123,
		cols: 80,
		rows: 24,
		process: 'zsh',
		handleFlowControl: false,
		onData: (listener: (data: string) => void) => subscribe(dataListeners, listener),
		onExit: (listener: (event: { exitCode: number; signal?: number }) => void) => subscribe(exitListeners, listener),
		write,
		resize,
		kill,
		clear: jest.fn(),
		pause: jest.fn(),
		resume: jest.fn(),
	} as IPty;
	return {
		process,
		write,
		resize,
		kill,
		emitData: (data) => dataListeners.forEach((listener) => listener(data)),
		emitExit: (exitCode, signal) => exitListeners.forEach((listener) => listener({ exitCode, signal })),
	};
}

function createOwner(id: number): WebContents {
	const owner = new EventEmitter() as EventEmitter & {
		id: number;
		send: jest.Mock;
		isDestroyed: jest.Mock;
	};
	owner.id = id;
	owner.send = jest.fn();
	owner.isDestroyed = jest.fn(() => false);
	return owner as unknown as WebContents;
}

function createBotManager(spawn: jest.Mock, launch: BotLaunch): PtyManager {
	return new PtyManager(
		{ info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as LoggerService,
		{ detect: () => ({ executable: '/bin/zsh', args: ['-l'] }) } as ShellDetector,
		{ get: async () => ({ PATH: '/usr/bin' }) } as EnvironmentManager,
		spawn,
		launch
	);
}

const SHOP = '11111111-1111-4111-8111-111111111111';
const chat = { id: 'chat-12345678', session: 'chat-12345678', program: 'claude' as const, cols: 80, rows: 24 };

it('routes PTY data only to the owner and enforces owner control', async () => {
	const harness = createPtyHarness();
	const owner = createOwner(7);
	const manager = new PtyManager(
		{ info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as LoggerService,
		{ detect: () => ({ executable: '/bin/zsh', args: ['-l'] }) } as ShellDetector,
		{ get: async () => ({ PATH: '/usr/bin' }) } as EnvironmentManager,
		jest.fn(() => harness.process)
	);

	await expect(
		manager.create(owner, { id: 'terminal-1234', cols: 80, rows: 24, cwd: process.cwd() })
	).resolves.toMatchObject({ id: 'terminal-1234', shell: '/bin/zsh' });
	harness.emitData('hel');
	harness.emitData('lo');
	expect(owner.send).not.toHaveBeenCalled();
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(owner.send).toHaveBeenCalledTimes(1);
	expect(owner.send).toHaveBeenCalledWith(TerminalChannels.data, {
		id: 'terminal-1234',
		data: 'hello',
	});
	expect(manager.write(7, 'terminal-1234', 'ls\r')).toBe(true);
	expect(harness.write).toHaveBeenCalledWith('ls\r');
	expect(manager.resize(7, 'terminal-1234', 120, 40)).toBe(true);
	expect(harness.resize).toHaveBeenCalledWith(120, 40);
	expect(() => manager.write(8, 'terminal-1234', 'whoami\r')).toThrow(
		'Terminal session is owned by another window.'
	);
});

it('reports natural exits and kills sessions when their owner is destroyed', async () => {
	const firstPty = createPtyHarness();
	const secondPty = createPtyHarness();
	const owner = createOwner(9);
	const processes = [firstPty.process, secondPty.process];
	const manager = new PtyManager(
		{ info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as LoggerService,
		{ detect: () => ({ executable: '/bin/zsh', args: ['-l'] }) } as ShellDetector,
		{ get: async () => ({}) } as EnvironmentManager,
		jest.fn(() => processes.shift() as IPty)
	);

	await manager.create(owner, { id: 'terminal-first', cols: 80, rows: 24 });
	firstPty.emitExit(0);
	expect(owner.send).toHaveBeenCalledWith(TerminalChannels.exit, {
		id: 'terminal-first',
		exitCode: 0,
		signal: undefined,
	});
	expect(manager.count).toBe(0);

	await manager.create(owner, { id: 'terminal-second', cols: 80, rows: 24 });
	owner.emit('destroyed');
	expect(secondPty.kill).toHaveBeenCalledTimes(1);
	expect(manager.count).toBe(0);
});

it('keeps a bot chat running without its window and replays it to the next one', async () => {
	const pty = createPtyHarness();
	const spawn = jest.fn(() => pty.process);
	const dispose = jest.fn();
	const manager = createBotManager(spawn, async () => ({ args: ['--bot'], env: { BOT: '1' }, dispose }));
	const first = createOwner(1);
	const second = createOwner(2);

	await manager.create(first, chat);
	expect(spawn).toHaveBeenCalledWith('/bin/claude', ['--bot'], expect.objectContaining({ env: { PATH: '/bin:/usr/bin', BOT: '1' } }));
	pty.emitData('hello ');
	first.emit('destroyed');
	expect(pty.kill).not.toHaveBeenCalled();
	expect(manager.watched(chat.id)).toBe(false);
	pty.emitData('world');

	await expect(manager.create(second, chat)).resolves.toMatchObject({ id: chat.id, replay: 'hello world' });
	expect(spawn).toHaveBeenCalledTimes(1);
	expect(pty.resize.mock.calls).toEqual([[80, 23], [80, 24]]);
	expect(manager.watched(chat.id)).toBe(true);
	pty.emitData('!');
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(first.send).not.toHaveBeenCalled();
	expect(second.send).toHaveBeenCalledTimes(1);
	expect(second.send).toHaveBeenCalledWith(TerminalChannels.data, { id: chat.id, data: '!' });
	expect(manager.write(2, chat.id, 'hi\r')).toBe(true);
	expect(() => manager.write(1, chat.id, 'hi\r')).toThrow('Terminal session is owned by another window.');
	expect(dispose).not.toHaveBeenCalled();
});

it('lets a window join a bot chat main is still starting, and ends it from main for every window', async () => {
	const pty = createPtyHarness();
	const spawn = jest.fn(() => pty.process);
	const dispose = jest.fn();
	const manager = createBotManager(spawn, async () => ({ args: [], dispose }));
	const owner = createOwner(3);

	const started = manager.create(undefined, chat);
	const joined = manager.create(owner, { ...chat, cols: 100, rows: 30 });
	await started;
	await expect(joined).resolves.toMatchObject({ id: chat.id, cols: 100, rows: 30, replay: '' });
	expect(spawn).toHaveBeenCalledTimes(1);
	expect(pty.resize.mock.calls).toEqual([[100, 30]]);

	manager.close(chat.id);
	expect(pty.kill).toHaveBeenCalledTimes(1);
	pty.emitExit(0, 1);
	expect(owner.send).toHaveBeenCalledWith(TerminalChannels.exit, { id: chat.id, exitCode: 0, signal: 1 });
	expect(dispose).toHaveBeenCalledTimes(1);
	expect(manager.count).toBe(0);
});

it('ends a bot chat for every window when one restarts it', async () => {
	const pty = createPtyHarness();
	const dispose = jest.fn();
	const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose }));
	const first = createOwner(4);
	const second = createOwner(5);

	await manager.create(first, chat);
	await manager.create(second, chat);
	expect(manager.kill(4, chat.id)).toBe(true);
	expect(pty.kill).toHaveBeenCalledTimes(1);
	expect(manager.count).toBe(0);
	pty.emitExit(0);
	expect(second.send).toHaveBeenCalledWith(TerminalChannels.exit, { id: chat.id, exitCode: 0, signal: undefined });
	expect(first.send).not.toHaveBeenCalled();
	expect(dispose).toHaveBeenCalledTimes(1);
	await expect(manager.create(first, { ...chat, session: 'chat-other123' })).rejects.toThrow(
		'A bot chat terminal must use the chat id.'
	);
});

it('ends a bot chat main closes while it is still starting, once it has started', async () => {
	const pty = createPtyHarness();
	let launched: () => void = () => undefined;
	const manager = createBotManager(
		jest.fn(() => pty.process),
		() => new Promise((resolve) => (launched = () => resolve({ args: [], dispose: jest.fn() })))
	);

	const started = manager.create(undefined, chat);
	await new Promise((resolve) => setTimeout(resolve, 0));
	manager.close(chat.id);
	launched();
	await expect(started).resolves.toMatchObject({ id: chat.id });
	expect(pty.kill).toHaveBeenCalledTimes(1);
});

it('starts a bot chat anew for a window that opens it while main is closing it', async () => {
	const first = createPtyHarness();
	const second = createPtyHarness();
	const processes = [first.process, second.process];
	const spawn = jest.fn(() => processes.shift() as IPty);
	const manager = createBotManager(spawn, async () => ({ args: [], dispose: jest.fn() }));
	const owner = createOwner(6);

	await manager.create(undefined, chat);
	first.emitData('old');
	manager.close(chat.id);
	manager.close(chat.id);
	expect(first.kill).toHaveBeenCalledTimes(1);
	const opened = manager.create(owner, chat);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(spawn).toHaveBeenCalledTimes(1);
	first.emitExit(0);
	await expect(opened).resolves.not.toHaveProperty('replay');
	expect(spawn).toHaveBeenCalledTimes(2);
	expect(manager.watched(chat.id)).toBe(true);
	expect(manager.write(6, chat.id, 'hi\r')).toBe(true);
	expect(second.write).toHaveBeenCalledWith('hi\r');
});

it('lets a window stop showing a bot chat, which runs on and replays when it opens it again', async () => {
	const pty = createPtyHarness();
	const spawn = jest.fn(() => pty.process);
	const manager = createBotManager(spawn, async () => ({ args: [], dispose: jest.fn() }));
	const owner = createOwner(8);

	await manager.create(owner, chat);
	manager.detach(8, chat.id);
	expect(manager.watched(chat.id)).toBe(false);
	expect(() => manager.write(8, chat.id, 'hi\r')).toThrow('Terminal session is owned by another window.');
	pty.emitData('hello');
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(owner.send).not.toHaveBeenCalled();
	expect(pty.kill).not.toHaveBeenCalled();

	await expect(manager.create(owner, chat)).resolves.toMatchObject({ replay: 'hello' });
	expect(spawn).toHaveBeenCalledTimes(1);
	expect(manager.watched(chat.id)).toBe(true);
});

it('sets the modes that trimmed output left on before a replay, and trims it at a sequence', async () => {
	const pty = createPtyHarness();
	const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));

	await manager.create(undefined, chat);
	const modes = '\x1b[?1049h\x1b[?25;2004l';
	pty.emitData(modes + 'x'.repeat(1024 * 1024 - modes.length));
	pty.emitData('y\x1b[?25h\x1b[1mbold');

	await expect(manager.create(createOwner(10), chat)).resolves.toMatchObject({
		replay: '\x1b[?1049h\x1b[?25l\x1b[?2004l\x1b[?25h\x1b[1mbold',
	});
});

it('refuses to start terminals after shutdown and ends those still starting', async () => {
	const pty = createPtyHarness();
	let launched: () => void = () => undefined;
	const manager = createBotManager(
		jest.fn(() => pty.process),
		() => new Promise((resolve) => (launched = () => resolve({ args: [], dispose: jest.fn() })))
	);

	const started = manager.create(undefined, chat);
	await new Promise((resolve) => setTimeout(resolve, 0));
	manager.shutdown();
	launched();
	await started;
	expect(pty.kill).toHaveBeenCalledTimes(1);
	await expect(manager.create(createOwner(11), { ...chat, id: 'chat-23456789', session: 'chat-23456789' })).rejects.toThrow(
		'The terminals are shut down.'
	);
});

const wait = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('a program that ends', () => {
	it('tells why it failed with the end of what it printed, as text', async () => {
		const pty = createPtyHarness();
		const dispose = jest.fn();
		const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose }));
		await manager.create(undefined, chat);
		pty.emitData(`${'x'.repeat(400)}\r\n\x1b[31mNo\x1b[Ccredit\x1b[0m left.\r\n`);
		pty.emitExit(2);
		const [code, last] = dispose.mock.calls[0];
		expect(code).toBe(2);
		expect(last).toHaveLength(300);
		expect(last.endsWith('No credit left.')).toBe(true);
	});

	it.each([
		[0, undefined, 0],
		[0, 9, -1],
	])('with code %s and signal %s gives no text', async (exitCode, signal, code) => {
		const pty = createPtyHarness();
		const dispose = jest.fn();
		const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose }));
		await manager.create(undefined, chat);
		pty.emitData('Bye');
		pty.emitExit(exitCode, signal);
		expect(dispose.mock.calls).toEqual([[code, undefined]]);
	});

	it('that could not start says so to its chat', async () => {
		const dispose = jest.fn();
		const manager = createBotManager(
			jest.fn(() => {
				throw new Error('posix_spawnp failed.');
			}),
			async () => ({ args: [], dispose })
		);
		await expect(manager.create(createOwner(20), chat)).rejects.toThrow('Unable to start /bin/claude: posix_spawnp failed.');
		expect(dispose.mock.calls).toEqual([[undefined, 'Unable to start /bin/claude: posix_spawnp failed.']]);
		expect(manager.count).toBe(0);
	});

	it('is ended by force when it does not go', async () => {
		const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
		const pty = createPtyHarness();
		const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
		await manager.create(undefined, chat);
		jest.useFakeTimers();
		Object.defineProperty(process, 'platform', { value: 'linux' });
		try {
			manager.close(chat.id);
			jest.advanceTimersByTime(2999);
			expect(pty.kill.mock.calls).toEqual([[]]);
			jest.advanceTimersByTime(1);
			expect(pty.kill.mock.calls).toEqual([[], ['SIGKILL']]);
		} finally {
			Object.defineProperty(process, 'platform', platform);
			jest.useRealTimers();
		}
	});
});

it('stars out a stored key in what a program prints and in its replay', async () => {
	const pty = createPtyHarness();
	const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
	const printed = jest.fn();
	manager.printed = printed;
	const owner = createOwner(21);
	await manager.create(owner, chat);
	pty.emitData('KEY=sk-stored-key\r\n');
	await wait(20);
	expect(owner.send).toHaveBeenCalledWith(TerminalChannels.data, { id: chat.id, data: 'KEY=*************\r\n' });
	expect(printed).toHaveBeenCalledWith(chat.id, 'KEY=*************\r\n');
	await expect(manager.create(createOwner(22), chat)).resolves.toMatchObject({ replay: 'KEY=*************\r\n' });
});

describe('what the app types into a bot chat', () => {
	it('is one paste where the program takes one, without what could end the paste', async () => {
		const pty = createPtyHarness();
		const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
		await manager.create(undefined, chat);
		pty.emitData('\x1b[?2004l\x1b[?2004h> ');
		await wait(20);
		expect(manager.type(chat.id, 'One\r\ntwo\x1b[201~\rrm -rf x\x03\tend', true)).toBe(true);
		expect(pty.write).toHaveBeenLastCalledWith('\x1b[200~One\ntwo[201~\nrm -rf x\tend\x1b[201~');
	});

	it('is one line where the program takes no paste', async () => {
		const pty = createPtyHarness();
		const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
		await manager.create(undefined, chat);
		pty.emitData('\x1b[?2004h> \x1b[?2004l');
		await wait(20);
		manager.type(chat.id, 'One\n  two\tthree', true);
		expect(pty.write).toHaveBeenLastCalledWith('One two three');
		manager.type(chat.id, '\r');
		expect(pty.write).toHaveBeenLastCalledWith('\r');
	});

	it('does not reach a shell of a window nor a program that is being closed', async () => {
		const shell = createPtyHarness();
		const bot = createPtyHarness();
		const processes = [shell.process, bot.process];
		const manager = createBotManager(jest.fn(() => processes.shift() as IPty), async () => ({ args: [], dispose: jest.fn() }));
		await manager.create(createOwner(23), { id: 'terminal-1234', cols: 80, rows: 24 });
		await manager.create(undefined, chat);
		expect(manager.type('terminal-1234', 'rm -rf x\r')).toBe(false);
		expect(manager.type('chat-unknown', 'x')).toBe(false);
		manager.close(chat.id);
		expect(manager.type(chat.id, 'x')).toBe(false);
		expect(shell.write).not.toHaveBeenCalled();
		expect(bot.write).not.toHaveBeenCalled();
	});
});

it('keeps the size each part of the output was printed at for the replay', async () => {
	const pty = createPtyHarness();
	const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
	await manager.create(createOwner(24), chat);
	pty.emitData('wide');
	manager.resize(24, chat.id, 40, 10);
	manager.resize(24, chat.id, 40, 10);
	pty.emitData('narrow');
	expect(pty.resize.mock.calls).toEqual([[40, 10]]);
	await expect(manager.create(createOwner(25), { ...chat, cols: 40, rows: 10 })).resolves.toMatchObject({ replay: 'wide\x1b[8;24;80tnarrow' });
});

it('gives the screen of a bot chat as text, drawn whole again once its start is gone', async () => {
	const pty = createPtyHarness();
	const manager = createBotManager(jest.fn(() => pty.process), async () => ({ args: [], dispose: jest.fn() }));
	await manager.create(undefined, chat);
	pty.emitData('Loading\r\x1b[2KReady');
	await expect(manager.screen(chat.id)).resolves.toBe('Ready');
	expect(pty.resize).not.toHaveBeenCalled();
	pty.emitData(`\x1b[?1049h${'x'.repeat(1024 * 1024)}\n`);
	await wait(20);
	pty.resize.mockImplementation((_cols: number, rows: number) => rows === 24 && pty.emitData('\x1b[H\x1b[2JMenu'));
	await expect(manager.screen(chat.id)).resolves.toBe('Menu');
	expect(pty.resize.mock.calls).toEqual([[80, 25], [80, 24]]);
	await expect(manager.screen('chat-unknown')).resolves.toBeUndefined();
});

describe('the windows of a terminal', () => {
	it('that reload end their shells and leave a bot chat to itself', async () => {
		const shell = createPtyHarness();
		const bot = createPtyHarness();
		const processes = [shell.process, bot.process];
		const manager = createBotManager(jest.fn(() => processes.shift() as IPty), async () => ({ args: [], dispose: jest.fn() }));
		const left = jest.fn();
		manager.left = left;
		const owner = createOwner(26);
		const emitter = owner as unknown as EventEmitter;
		await manager.create(owner, { id: 'terminal-1234', cols: 80, rows: 24 });
		await manager.create(owner, chat);
		expect(manager.shells(26)).toBe(true);
		emitter.emit('did-start-navigation', {}, 'kucedr://app#/bots', true, true);
		emitter.emit('did-start-navigation', {}, 'https://ads.example', false, false);
		expect(manager.count).toBe(2);
		emitter.emit('did-start-navigation', {}, 'kucedr://app', false, true);
		expect(shell.kill).toHaveBeenCalledTimes(1);
		expect(bot.kill).not.toHaveBeenCalled();
		expect(left.mock.calls).toEqual([[chat.id]]);
		expect(manager.shells(26)).toBe(false);
		expect(emitter.eventNames()).toEqual([]);
	});

	it('that reload while a shell is starting get none', async () => {
		let ready: (environment: Record<string, string>) => void = () => undefined;
		const spawn = jest.fn();
		const manager = new PtyManager(
			{ info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as LoggerService,
			{ detect: () => ({ executable: '/bin/zsh', args: [] }) } as ShellDetector,
			{ get: () => new Promise((resolve) => (ready = resolve)) } as unknown as EnvironmentManager,
			spawn
		);
		const owner = createOwner(27);
		const started = manager.create(owner, { id: 'terminal-1234', cols: 80, rows: 24 });
		(owner as unknown as EventEmitter).emit('did-start-navigation', {}, 'kucedr://app', false, true);
		ready({});
		await expect(started).rejects.toThrow('The terminal window is no longer available.');
		expect(spawn).not.toHaveBeenCalled();
	});

	it('end a bot chat that they show or that none shows, and no other', async () => {
		const first = createPtyHarness();
		const second = createPtyHarness();
		const processes = [first.process, second.process];
		const manager = createBotManager(jest.fn(() => processes.shift() as IPty), async () => ({ args: [], dispose: jest.fn() }));
		await manager.create(createOwner(28), chat);
		expect(manager.watched(chat.id, 28)).toBe(true);
		expect(manager.watched(chat.id, 29)).toBe(false);
		expect(() => manager.kill(29, chat.id)).toThrow('Terminal session is owned by another window.');
		expect(() => manager.resize(29, chat.id, 10, 10)).toThrow('Terminal session is owned by another window.');
		expect(first.kill).not.toHaveBeenCalled();
		manager.detach(28, chat.id);
		expect(manager.kill(29, chat.id)).toBe(true);
		expect(first.kill).toHaveBeenCalledTimes(1);
		expect(manager.kill(29, chat.id)).toBe(false);
	});
});

it('starts a terminal only in a folder that is there', async () => {
	const root = mkdtempSync(path.join(tmpdir(), 'terminal-cwd-'));
	const spawn = jest.fn(() => createPtyHarness().process);
	const manager = createBotManager(spawn, async () => undefined);
	const file = path.join(root, 'file');
	writeFileSync(file, '');
	try {
		for (const [cwd, message] of [['relative', 'must be absolute'], [path.join(root, 'none'), 'unavailable'], [file, 'unavailable']])
			await expect(manager.create(createOwner(30), { id: 'terminal-1234', cols: 80, rows: 24, cwd })).rejects.toThrow(message);
		await expect(manager.create(createOwner(30), chat)).rejects.toThrow('The bot of this terminal was not found.');
		expect(spawn).not.toHaveBeenCalled();
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

it('opens no more than its limit of terminals', async () => {
	const manager = createBotManager(jest.fn(() => createPtyHarness().process), async () => undefined);
	const owner = createOwner(31);
	const create = (id: number): Promise<unknown> => manager.create(owner, { id: `terminal-${1000 + id}`, cols: 80, rows: 24 });
	await create(0);
	await expect(create(0)).rejects.toThrow('already exists');
	for (let id = 1; id < 32; id += 1) await create(id);
	await expect(create(32)).rejects.toThrow('at most 32 can be open');
	expect(manager.count).toBe(32);
});

describe('with the agents daemon', () => {
	const kept = (session: string, launch?: object): object => ({ shell: '/bin/claude', args: [], cwd: '/tmp', createdAt: 5, session, ...(launch ? { launch } : {}) });
	const launched = { id: 'terminal-1', token: 't', program: 'claude', session: chat.id, workspace: 'default' };
	const daemonOf = (ptys: Map<string, PtyHarness> = new Map(), items: object[] = []) => ({
		port: 4321,
		runs: jest.fn(async () => true),
		connect: jest.fn(async () => items),
		pty: jest.fn((id: string) => ptys.get(id)!.process),
		spawn: jest.fn(async (..._args: unknown[]) => createPtyHarness().process),
		disconnect: jest.fn(),
	});
	const managerOf = (daemon: object, { launch, adopt, earlier, spawn }: { launch?: BotLaunch; adopt?: BotAdopt; earlier?: object; spawn?: jest.Mock } = {}) => {
		const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
		const manager = new PtyManager(
			logger as unknown as LoggerService,
			{ detect: () => ({ executable: '/bin/zsh', args: [] }) } as ShellDetector,
			{ get: async () => ({ PATH: '/usr/bin' }) } as EnvironmentManager,
			spawn ?? jest.fn(() => createPtyHarness().process),
			launch,
			daemon as AgentsDaemon,
			adopt,
			earlier as AgentsDaemon
		);
		return { manager, logger };
	};
	const item = (id: string, session: string, launch?: object, buffer = ''): object => ({ id, pid: 9, cols: 80, rows: 24, buffer, meta: kept(session, launch) });
	const leftover = path.join(userDataLocation(), 'terminal', 'terminal-gone.header');

	beforeEach(() => {
		mkdirSync(path.dirname(leftover), { recursive: true });
		writeFileSync(leftover, 'x');
	});
	afterEach(() => {
		runners.clear();
		rmSync(leftover, { force: true });
	});

	it('runs a bot chat there under an id of its own, and a plain shell in the app', async () => {
		const daemon = daemonOf();
		const spawn = jest.fn(() => createPtyHarness().process);
		const launch = jest.fn(async () => ({ args: ['--bot'], env: { BOT: '1' }, dispose: jest.fn(), launch: launched as never }));
		const { manager } = managerOf(daemon, { launch, spawn });
		await manager.create(createOwner(40), { id: 'terminal-1234', cols: 80, rows: 24 });
		expect(daemon.connect).not.toHaveBeenCalled();
		expect(spawn).toHaveBeenCalledTimes(1);
		await manager.create(undefined, chat);
		expect(spawn).toHaveBeenCalledTimes(1);
		expect(launch).toHaveBeenCalledWith('claude', chat.id, { PATH: '/bin:/usr/bin' }, 4321);
		const [id, file, args, options, meta, hook] = daemon.spawn.mock.calls[0];
		expect(id).not.toBe(chat.id);
		expect([file, args, options]).toEqual(['/bin/claude', ['--bot'], expect.objectContaining({ env: { PATH: '/bin:/usr/bin', BOT: '1' } })]);
		expect(meta).toMatchObject({ session: chat.id, launch: launched });
		expect(hook).toBe(launched);
	});

	it('runs a bot chat in the app when the daemon does not start', async () => {
		const daemon = { ...daemonOf(), connect: jest.fn(async () => Promise.reject(new Error('The agents daemon did not start.'))) };
		const spawn = jest.fn(() => createPtyHarness().process);
		const launch = jest.fn(async () => ({ args: [], dispose: jest.fn() }));
		const { manager, logger } = managerOf(daemon, { launch, spawn });
		await expect(manager.create(undefined, chat)).resolves.toMatchObject({ id: chat.id });
		expect(launch).toHaveBeenCalledWith('claude', chat.id, expect.anything(), undefined);
		expect(spawn).toHaveBeenCalledTimes(1);
		expect(daemon.spawn).not.toHaveBeenCalled();
		expect(logger.warn).toHaveBeenCalledTimes(1);
	});

	it('takes on what it kept running, and shows it to a window that asked before', async () => {
		const pty = createPtyHarness();
		const daemon = daemonOf(new Map([['p1', pty]]), [item('p1', chat.id, launched, 'KEY=sk-stored-key')]);
		const dispose = jest.fn();
		const adopt = jest.fn(async () => dispose);
		const { manager } = managerOf(daemon, { adopt });
		let ready: () => void = () => undefined;
		const adopted = manager.adopt(new Promise<void>((resolve) => (ready = resolve)));
		const opened = manager.create(createOwner(41), chat);
		await wait();
		expect(manager.count).toBe(0);
		ready();
		await adopted;
		await expect(opened).resolves.toMatchObject({ id: chat.id, shell: '/bin/claude', createdAt: 5, replay: 'KEY=*************' });
		expect(adopt).toHaveBeenCalledWith(launched, 4321);
		expect(daemon.spawn).not.toHaveBeenCalled();
		expect(existsSync(leftover)).toBe(false);
		pty.emitExit(3);
		expect(dispose).toHaveBeenCalledWith(3, 'KEY=*************');
		expect(manager.count).toBe(0);
	});

	it('ends the shells of a workspace that is removed, also those it kept running, and no other', async () => {
		const [own, other, bots, old, plain] = Array.from({ length: 5 }, createPtyHarness);
		const daemon = daemonOf(new Map([['p1', old]]), [{ ...item('p1', 'shell-old'), meta: { ...kept('shell-old'), workspace: SHOP } }]);
		const started = [own, other, bots];
		daemon.spawn.mockImplementation(async () => started.shift()!.process);
		const launch = jest.fn(async () => ({ args: [], dispose: jest.fn() }));
		const { manager } = managerOf(daemon, { launch, spawn: jest.fn(() => plain.process) });
		const within = <T>(id: string, run: () => T): T => workspaceScope.run(resolveWorkspace(id), run);
		const shell = (id: string) => ({ id, session: id, cols: 80, rows: 24 });
		writeWorkspaces([{ id: SHOP, name: 'Shop', folder: tmpdir() }]);
		try {
			await manager.adopt(Promise.resolve());
			await within(SHOP, () => manager.create(createOwner(42), shell('shell-own')));
			await within('default', () => manager.create(createOwner(42), shell('shell-other')));
			await within(SHOP, () => manager.create(createOwner(42), chat));
			expect(daemon.spawn.mock.calls.map(([, , , , meta]) => (meta as { workspace?: string }).workspace)).toEqual([SHOP, 'default', undefined]);

			await manager.closeWorkspace(SHOP);
			expect([own, old, other, bots].map(({ kill }) => kill.mock.calls.length)).toEqual([1, 1, 0, 0]);
		} finally {
			writeWorkspaces([]);
			for (const { emitExit } of [own, old]) emitExit(0);
		}
	});

	it('takes on those of an earlier version of the app too', async () => {
		const [old, now] = [createPtyHarness(), createPtyHarness()];
		const { manager } = managerOf(daemonOf(new Map([['p2', now]]), [item('p2', 'chat-22222222')]), { earlier: { ...daemonOf(new Map([['p1', old]]), [item('p1', chat.id, launched)]), port: undefined }, adopt: async () => jest.fn() });
		await manager.adopt(Promise.resolve());
		expect(manager.count).toBe(2);
		manager.type(chat.id, 'a');
		manager.type('chat-22222222', 'b');
		expect(old.write).toHaveBeenCalledWith('a');
		expect(now.write).toHaveBeenCalledWith('b');
	});

	it('leaves what the programs tell with the daemon while the chats are locked', async () => {
		const pty = createPtyHarness();
		const adopt = jest.fn();
		const { manager } = managerOf(daemonOf(new Map([['p1', pty]]), [item('p1', chat.id, launched)]), { adopt });
		await manager.adopt(Promise.resolve(), true);
		expect(adopt).not.toHaveBeenCalled();
		expect(manager.count).toBe(1);
		const answered = jest.fn();
		void Promise.resolve(runners.get('terminal-1')!('{}')).then(answered);
		pty.emitExit(0);
		await wait();
		expect(answered).not.toHaveBeenCalled();
		expect(manager.count).toBe(1);
		expect(existsSync(leftover)).toBe(true);
	});

	it('keeps the tokens of the last start when it cannot say what still runs', async () => {
		const daemon = { ...daemonOf(), connect: jest.fn(async () => Promise.reject(new Error('The agents daemon did not answer.'))) };
		const { manager, logger } = managerOf(daemon);
		await expect(manager.adopt(Promise.resolve())).resolves.toBeUndefined();
		expect(logger.warn).toHaveBeenCalledTimes(1);
		expect(existsSync(leftover)).toBe(true);
	});

	it('leaves its programs running at a quit and ends those of the app', async () => {
		const held = createPtyHarness();
		const closing = createPtyHarness();
		const own = createPtyHarness();
		const programs = [held, closing];
		const daemon = { ...daemonOf(), spawn: jest.fn(async () => programs.shift()!.process) };
		const disposed: string[] = [];
		const { manager } = managerOf(daemon, { spawn: jest.fn(() => own.process), launch: async (_program, session) => ({ args: [], dispose: () => void disposed.push(session) }) });
		await manager.create(undefined, chat);
		await manager.create(undefined, { ...chat, id: 'chat-22222222', session: 'chat-22222222' });
		await manager.create(createOwner(42), { id: 'terminal-1234', cols: 80, rows: 24 });
		manager.close('chat-22222222');
		manager.shutdown();
		expect(held.kill).not.toHaveBeenCalled();
		expect(own.kill).toHaveBeenCalledTimes(1);
		expect(disposed).toEqual(['chat-22222222']);
		expect(daemon.disconnect).toHaveBeenCalledTimes(1);
		expect(manager.count).toBe(0);
	});
});
