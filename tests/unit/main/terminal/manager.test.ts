import { EventEmitter } from 'node:events';
import type { WebContents } from 'electron';
import type { IDisposable, IPty } from 'node-pty';
import type { LoggerService } from '../../../../src/main/shared';
import type { BotLaunch } from '../../../../src/main/terminal/bot';
import type { EnvironmentManager } from '../../../../src/main/terminal/environment';
import { PtyManager } from '../../../../src/main/terminal/manager';
import type { ShellDetector } from '../../../../src/main/terminal/shell';
import { TerminalChannels } from '../../../../src/shared/ipc_channels_definitions';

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
