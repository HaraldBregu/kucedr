import { executionScope } from '../../../../../src/main/agent/execution/scope';
import type { Tool } from '../../../../../src/main/agent/types';

const scope = { ownerId: 'window:1', source: 'interactive' as const, sessionId: 'session', runId: 'run' };
const ownedRun = (tool: Tool, input: Record<string, unknown>, signal?: AbortSignal) => executionScope.run(scope, () => tool.run(input, signal));

import { EventEmitter } from 'node:events';
import os from 'node:os';

const spawn = jest.fn();

jest.mock('node:child_process', () => ({ spawn }));

import { execTool } from '../../../../../src/main/agent/tools/core/bash';
import type { ExecSandbox } from '../../../../../src/main/agent/sandbox';
import {
	processTool,
	registry,
	type ProcessSession,
} from '../../../../../src/main/agent/tools/core/process';

function childProcess() {
	const child = new EventEmitter() as EventEmitter & {
		pid: number;
		stdout: EventEmitter & { setEncoding: jest.Mock };
		stderr: EventEmitter & { setEncoding: jest.Mock };
		stdin: { write: jest.Mock; on: jest.Mock; end: jest.Mock };
		kill: jest.Mock;
		unref: jest.Mock;
	};
	child.pid = 42;
	child.stdout = Object.assign(new EventEmitter(), { setEncoding: jest.fn() });
	child.stderr = Object.assign(new EventEmitter(), { setEncoding: jest.fn() });
	child.stdin = { write: jest.fn(), on: jest.fn(), end: jest.fn() };
	child.unref = jest.fn();
	child.kill = jest.fn(() => {
		queueMicrotask(() => child.emit('close', null, 'SIGTERM'));
		return true;
	});
	return child;
}

function spawnReturning(child: ReturnType<typeof childProcess>): void {
	spawn.mockImplementation((command: string) => {
		if (!/taskkill/i.test(command)) return child;
		queueMicrotask(() => child.emit('close', null, 'SIGTERM'));
		return Object.assign(new EventEmitter(), { unref: jest.fn() });
	});
}

function killed(child: ReturnType<typeof childProcess>): void {
	if (process.platform === 'win32')
		expect(spawn).toHaveBeenCalledWith(expect.stringMatching(/taskkill\.exe$/i), ['/PID', String(child.pid), '/T'], expect.anything());
	else expect(child.kill).toHaveBeenCalledWith('SIGTERM');
}

function sandbox(): ExecSandbox {
	return {
		temporaryDirectory: os.tmpdir(),
		wrap: jest.fn(async (command: string) => ({ command, args: [], env: {}, commandId: 'id' })),
		track: jest.fn(),
		cleanup: jest.fn(),
		annotate: jest.fn((_id: string, stderr: string) => stderr),
	} as unknown as ExecSandbox;
}

it('kills only the exec child when its run is cancelled', async () => {
	const child = childProcess();
	const unrelated = childProcess();
	spawnReturning(child);
	registry.register({
		id: 'unrelated',
		scope,
		pid: unrelated.pid,
		command: 'other',
		workdir: '/tmp',
		roots: [],
		executionMode: 'sandbox',
		startedAt: Date.now(),
		stdout: '',
		stderr: '',
		exitCode: undefined,
		exitSignal: undefined,
		exited: false,
		child: unrelated as never,
	});
	const controller = new AbortController();
	const result = ownedRun(execTool(sandbox()),
		{ command: 'long command', workdir: os.tmpdir(), yieldMs: 10_000 },
		controller.signal
	);
	const reason = new Error('cancel exec');
	controller.abort(reason);

	await expect(result).rejects.toBe(reason);
	killed(child);
	expect(unrelated.kill).not.toHaveBeenCalled();
	expect(registry.get('unrelated')).toBeDefined();
	registry.remove('unrelated');
});

it('kills a background exec cancelled before its spawn acknowledgement', async () => {
	const child = childProcess();
	spawnReturning(child);
	const controller = new AbortController();
	const result = ownedRun(execTool(sandbox()),
		{ command: 'background command', workdir: os.tmpdir(), background: true },
		controller.signal
	);
	const reason = new Error('cancel background exec');
	controller.abort(reason);

	await expect(result).rejects.toBe(reason);
	killed(child);
});

it('keeps background exec ownership until the parent run is cancelled', async () => {
	const child = childProcess();
	spawnReturning(child);
	const controller = new AbortController();
	const result = ownedRun(execTool(sandbox()),
		{ command: 'background command', workdir: os.tmpdir(), background: true },
		controller.signal
	);
	await new Promise((resolve) => setImmediate(resolve));
	child.emit('spawn');
	await expect(result).resolves.toMatchObject({ background: true, pid: child.pid });
	controller.abort(new Error('cancel owning run'));

	killed(child);
});

it('kills and removes a yielded exec session when its parent run is cancelled', async () => {
	const child = childProcess();
	spawnReturning(child);
	const controller = new AbortController();
	const result = await ownedRun(execTool(sandbox()),
		{ command: 'yielded command', workdir: os.tmpdir(), yieldMs: 0 },
		controller.signal
	);
	const sessionId = (result as { sessionId: string }).sessionId;
	expect(registry.get(sessionId)).toBeDefined();
	controller.abort(new Error('cancel owning run'));

	killed(child);
	expect(registry.get(sessionId)).toBeUndefined();
});

it('cancels a process poll without killing or removing its existing session', async () => {
	const child = childProcess();
	const session: ProcessSession = {
		id: 'existing',
		scope,
		pid: child.pid,
		command: 'existing command',
		workdir: '/tmp',
		roots: [],
		executionMode: 'sandbox',
		startedAt: Date.now(),
		stdout: '',
		stderr: '',
		exitCode: undefined,
		exitSignal: undefined,
		exited: false,
		child: child as never,
	};
	registry.register(session);
	const controller = new AbortController();
	const result = ownedRun(processTool,
		{ action: 'poll', sessionId: session.id, timeout: 30_000 },
		controller.signal
	);
	const reason = new Error('cancel poll');
	controller.abort(reason);

	await expect(result).rejects.toBe(reason);
	expect(child.kill).not.toHaveBeenCalled();
	expect(registry.get(session.id)).toBe(session);
	registry.remove(session.id);
});

it('limits process listing and input to the originating owner and session', async () => {
	const child = childProcess();
	const session: ProcessSession = {
		id: 'isolated', scope, pid: child.pid, command: 'sensitive command', workdir: os.tmpdir(), roots: [],
		executionMode: 'sandbox', startedAt: Date.now(), stdout: 'private output', stderr: '',
		exitCode: undefined, exitSignal: undefined, exited: false, child: child as never,
	};
	registry.register(session);
	try {
		const foreign = { ...scope, ownerId: 'channel:untrusted', source: 'channel' as const };
		await expect(executionScope.run(foreign, () => processTool.run({ action: 'list' }))).resolves.toEqual([]);
		await expect(executionScope.run(foreign, () => processTool.run({ action: 'log', sessionId: session.id }))).rejects.toThrow('not found');
		await expect(executionScope.run(foreign, () => processTool.run({ action: 'send-keys', sessionId: session.id, literal: 'whoami' }))).rejects.toThrow('not found');
		expect(child.stdin.write).not.toHaveBeenCalled();
		await expect(ownedRun(processTool, { action: 'send-keys', sessionId: session.id, literal: 'ok' })).resolves.toMatchObject({ sent: 'ok' });
		expect(child.stdin.write).toHaveBeenCalledWith('ok');
	} finally { registry.remove(session.id); }
});

it('requires an owner for direct process access', async () => {
	await expect(processTool.run({ action: 'list' })).rejects.toThrow('owning session');
});

const held = (id: string, more: Partial<ProcessSession> = {}): ProcessSession =>
	registry.register({
		id, scope, pid: 1, command: id, workdir: os.tmpdir(), roots: [], executionMode: 'sandbox', startedAt: 0, output: '',
		received: 0, polled: 0, exitCode: undefined, exitSignal: undefined, exited: false, child: childProcess() as never, ...more,
	});

it('sends named keys and escapes to a terminal', async () => {
	const { child } = held('tty', { pty: true });
	const keys: [string, string][] = [['Enter', '\r'], ['Ctrl+C', '\x03'], ['Up', '\x1b[A'], ['\\x1b:q', '\x1b:q'], ['yes', 'yes']];
	try {
		for (const [bytes, sent] of keys) {
			await ownedRun(processTool, { action: 'send-keys', sessionId: 'tty', bytes });
			expect(child.stdin!.write).toHaveBeenLastCalledWith(sent);
		}
		await expect(ownedRun(processTool, { action: 'send-keys', sessionId: 'tty' })).rejects.toThrow('bytes or literal');
	} finally { registry.remove('tty'); }
});

it('asks again for keys typed into a command outside the sandbox', () => {
	held('host', { executionMode: 'host', pty: true });
	held('boxed', { roots: ['/out'] });
	try {
		const access = (input: Record<string, unknown>) => executionScope.run(scope, () => processTool.access!(input));
		expect(access({ action: 'send-keys', sessionId: 'host' })).toEqual({ read: [os.tmpdir()], folders: true, host: true });
		expect(access({ action: 'poll', sessionId: 'host' })).toEqual({});
		expect(access({ action: 'send-keys', sessionId: 'boxed' })).toEqual({ exec: [os.tmpdir(), '/out'], managed: true });
	} finally { registry.remove('host'); registry.remove('boxed'); }
});

it('keeps the last 20 ended commands of a chat, and every one that runs', () => {
	held('running');
	for (let index = 0; index < 25; index += 1) held(`ended-${index}`, { exited: true });
	held('last');
	try {
		const ids = executionScope.run(scope, () => registry.list().map((session) => session.id));
		expect(ids).toEqual(['running', ...Array.from({ length: 20 }, (_, index) => `ended-${index + 5}`), 'last']);
	} finally { for (const id of ['running', 'last', ...Array.from({ length: 25 }, (_, index) => `ended-${index}`)]) registry.remove(id); }
});

it('waits for new output, and says when more came than it shows', async () => {
	const session = held('chatty', { output: 'old', received: 3, polled: 3 });
	try {
		const poll = ownedRun(processTool, { action: 'poll', sessionId: 'chatty', timeout: 5_000 });
		registry.append(session, 'new');
		await expect(poll).resolves.toMatchObject({ output: 'new', exited: false });
		registry.append(session, Array.from({ length: 3_000 }, (_, index) => `${index}`).join('\n'));
		const { output } = (await ownedRun(processTool, { action: 'poll', sessionId: 'chatty', timeout: 0 })) as { output: string };
		expect(output.startsWith('1000\n')).toBe(true);
		expect(output).toContain('[Showing the last 2000 lines of the new output. Use log for the rest.]');
	} finally { registry.remove('chatty'); }
});
