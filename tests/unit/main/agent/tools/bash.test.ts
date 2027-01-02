import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../../src/main/shared/user_data_location', () => {
	const real = jest.requireActual<typeof fs>('node:fs');
	const directory = real.realpathSync(
		real.mkdtempSync(jest.requireActual<typeof path>('node:path').join(jest.requireActual<typeof os>('node:os').tmpdir(), 'kucedr-bash-'))
	);
	return { userDataLocation: () => directory };
});

import { executionScope, type ExecutionScope } from '../../../../../src/main/agent/execution/scope';
import type { ExecSandbox } from '../../../../../src/main/agent/sandbox';
import { opened } from '../../../../../src/main/agent/sandbox/sites';
import { execTool } from '../../../../../src/main/agent/tools/core/bash';
import { MAX_LINES } from '../../../../../src/main/agent/tools/core/limit';
import { processTool, registry } from '../../../../../src/main/agent/tools/core/process';
import { forgetRuns, listRuns, stopRun } from '../../../../../src/main/runs';
import { userDataLocation } from '../../../../../src/main/shared/user_data_location';

const data = userDataLocation();
const workspace = path.join(data, 'workspace');
const temporaryDirectory = path.join(data, 'tmp');
const scope: ExecutionScope = { ownerId: 'window:1', source: 'interactive', sessionId: 'chat-1', runId: 'run' };
const node = `'${process.execPath}' -e`;

const sandbox = {
	temporaryDirectory,
	wrap: jest.fn(async (command: string) => ({ command: '/bin/sh', args: ['-c', command], env: { IN_SANDBOX: 'yes' } })),
	track: jest.fn(),
	cleanup: jest.fn(),
	annotate: jest.fn((_id: string, output: string, failed: boolean) => (failed ? `${output}[hint]` : output)),
	requiredRoots: jest.fn((): string[] => []),
};
const bash = execTool(sandbox as unknown as ExecSandbox);

interface Result {
	output: string;
	exitCode?: number;
	signal?: string;
	timedOut?: boolean;
	truncated?: boolean;
	background?: boolean;
	sessionId?: string;
}
const run = (input: Record<string, unknown>, signal?: AbortSignal, from = scope): Promise<Result> =>
	executionScope.run(from, () => bash.run(input, signal)) as Promise<Result>;
const manage = (input: Record<string, unknown>, from = scope): Promise<never> =>
	executionScope.run(from, () => processTool.run(input)) as Promise<never>;
const ended = async (sessionId: string): Promise<void> => {
	while (!registry.get(sessionId)?.exited) await new Promise((resolve) => setTimeout(resolve, 5));
};

beforeAll(() => fs.mkdirSync(workspace, { recursive: true }));

afterEach(() => {
	registry.terminate();
	forgetRuns('chat-1');
});

afterAll(async () => {
	await new Promise((resolve) => setTimeout(resolve, 50));
	fs.rmSync(data, { recursive: true, force: true });
});

describe('a command', () => {
	it('runs in the workspace, in the sandbox, and answers with one output and its exit code', async () => {
		const result = await run({ command: 'pwd; echo wrong >&2; echo $IN_SANDBOX; exit 3' });
		expect(result).toEqual({ output: expect.any(String), exitCode: 3, signal: null, durationMs: expect.any(Number) });
		expect(result.output.split('\n').sort()).toEqual(['[hint]', 'wrong', 'yes', workspace].sort());
		expect(sandbox.wrap).toHaveBeenCalledWith(expect.any(String), workspace, expect.any(String), undefined, []);
		expect(sandbox.cleanup).toHaveBeenCalledTimes(1);
	});

	it('gets no input, no colours and no pager, and none of the secrets of the app', async () => {
		process.env.KUCEDR_TEST_SECRET = 'sk-secret';
		try {
			const { output } = await run({ command: 'cat; echo "$NO_COLOR $TERM $PAGER [$KUCEDR_TEST_SECRET] $OWN"', env: { OWN: 'mine' } });
			expect(output).toBe('1 dumb cat [] mine\n');
		} finally {
			delete process.env.KUCEDR_TEST_SECRET;
		}
	});

	it.each(['PATH', 'NODE_OPTIONS', 'LD_PRELOAD', 'DYLD_INSERT_LIBRARIES', 'BASH_ENV', 'BAD-NAME'])('may not set %s for the sandbox launcher', async (name) => {
		await expect(run({ command: 'true', env: { [name]: 'x' } })).rejects.toThrow(name);
		expect(sandbox.wrap).not.toHaveBeenCalled();
	});

	it('says which folder is missing', async () => {
		await expect(run({ command: 'true', workdir: 'gone' })).rejects.toThrow(`Working directory does not exist: ${path.join(workspace, 'gone')}`);
	});

	it('is cut to its last lines and names the file that holds all of it', async () => {
		const { output, truncated } = await run({ command: `${node} 'for (let i = 1; i <= 5000; i++) console.log("line " + i)'` });
		expect(truncated).toBe(true);
		const [, first, last, total, file] = /\[Showing lines (\d+)-(\d+) of (\d+)\. Full output: (.+)\]$/.exec(output)!;
		expect([last, total]).toEqual(['5001', '5001']);
		expect(Number(first)).toBe(5001 - MAX_LINES + 1);
		expect(output.startsWith(`line ${first}\n`)).toBe(true);
		expect(path.dirname(file!)).toBe(temporaryDirectory);
		while (fs.readFileSync(file!, 'utf8').split('\n').length < 5001) await new Promise((resolve) => setTimeout(resolve, 5));
		expect(fs.readFileSync(file!, 'utf8').startsWith('line 1\nline 2\n')).toBe(true);
	});

	it('is stopped with everything it started once its time is over', async () => {
		const mark = path.join(workspace, 'late.txt');
		const result = await run({ command: `(sleep 1; echo late > '${mark}') & sleep 30`, timeout: 0.2 });
		expect(result).toMatchObject({ timedOut: true, signal: 'SIGTERM' });
		await new Promise((resolve) => setTimeout(resolve, 1_200));
		expect(fs.existsSync(mark)).toBe(false);
	});

	it('reaches the sites approved for it only while it runs', async () => {
		const go = path.join(workspace, 'sites');
		const running = run({ command: `while [ ! -f '${go}' ]; do sleep 0.02; done`, allowHosts: ['Example.com '] });
		while (opened.size === 0) await new Promise((resolve) => setImmediate(resolve));
		expect([...opened.values()]).toEqual([['example.com']]);
		fs.writeFileSync(go, '');
		await running;
		expect(opened.size).toBe(0);
	});

	it('leaves no site open when it cannot be started', async () => {
		sandbox.wrap.mockResolvedValueOnce({ command: '/bin/sh', args: ['-c', 'a\0b'], env: { IN_SANDBOX: 'yes' } });
		await expect(run({ command: 'true', allowHosts: ['example.com'] })).rejects.toThrow('null bytes');
		expect(opened.size).toBe(0);
		expect(sandbox.cleanup).toHaveBeenCalledTimes(1);
	});

	it('leaves no site open when the computer has no file handles left for it', async () => {
		const spawn = jest.spyOn(childProcess, 'spawn').mockReturnValueOnce(Object.assign(new EventEmitter(), { kill: () => false }) as never);
		await expect(run({ command: 'true', allowHosts: ['example.com'] })).rejects.toThrow();
		spawn.mockRestore();
		expect(opened.size).toBe(0);
	});

	it('goes on in the background once its longest wait is over, the wait for the sandbox counted in', async () => {
		const real = Date.now;
		const clock = jest.spyOn(Date, 'now');
		sandbox.wrap.mockImplementationOnce(async (command) => {
			clock.mockImplementation(() => real() + 60 * 60_000);
			return { command: '/bin/sh', args: ['-c', command], env: { IN_SANDBOX: 'yes' } };
		});
		await expect(run({ command: 'exec sleep 30', yieldMs: 60_000 })).resolves.toMatchObject({ background: true });
		clock.mockRestore();
		registry.terminate();
		while (sandbox.cleanup.mock.calls.length === 0) await new Promise((resolve) => setImmediate(resolve));
	});

	it.each(['com', 'co.uk', 'https://example.com', '*.example.com', ''])('may not ask for the site "%s"', async (host) => {
		await expect(run({ command: 'true', allowHosts: [host] })).rejects.toThrow();
	});

	it('leaves the sandbox only when elevated, and then without an environment of its own', async () => {
		const { output } = await run({ command: 'echo "[$IN_SANDBOX]"', elevated: true });
		expect(output).toBe('[]\n');
		expect(sandbox.wrap).not.toHaveBeenCalled();
		expect(() => bash.parseInput({ command: 'true', elevated: true, env: { A: 'b' } })).toThrow('cannot override the environment');
	});

	it('belongs to a chat', async () => {
		await expect(bash.run({ command: 'true' })).rejects.toThrow('owning session');
	});
});

describe('what a command asks for', () => {
	const access = (input: Record<string, unknown>) => bash.access!({ command: 'ls', ...input });

	it('is the folders it reads, the ones it writes and the sites it reaches', () => {
		expect(access({ readRoots: ['../notes'], additionalRoots: ['../out'], allowHosts: ['example.com'] })).toEqual({
			read: [workspace, path.join(data, 'notes')],
			exec: [path.join(data, 'out')],
			folders: true,
			hosts: ['example.com'],
		});
	});

	it('is each file with sign-ins that it names', () => {
		fs.writeFileSync(path.join(workspace, '.env'), 'KEY=1');
		expect(access({ command: 'cat .env "missing.pem" notes.txt' })).toEqual({ read: [workspace, path.join(workspace, '.env')], exec: [], folders: true });
	});

	it('is the host when elevated, with no sites or read folders to grant', () => {
		expect(access({ elevated: true, workdir: '..', additionalRoots: ['out'] })).toEqual({
			read: [data],
			exec: [path.join(data, 'out')],
			folders: true,
			host: true,
		});
	});

	it('adds the folders the sandbox needs before the user is asked', () => {
		sandbox.requiredRoots.mockReturnValueOnce(['/cache']);
		expect(bash.parseInput({ command: 'npm ci', additionalRoots: ['../out'] })).toMatchObject({ additionalRoots: ['../out', '/cache'] });
		expect(sandbox.requiredRoots).toHaveBeenLastCalledWith([path.join(data, 'out')]);
	});
});

describe('a command left running', () => {
	it('tells only what is new at each look, and how it ended', async () => {
		const go = path.join(workspace, 'go');
		const started = await run({ command: `echo one; while [ ! -f '${go}' ]; do sleep 0.02; done; echo two; exit 4`, yieldMs: 1_000 });
		expect(started).toMatchObject({ background: true, output: 'one\n' });
		const { sessionId } = started;
		await expect(manage({ action: 'poll', sessionId, timeout: 0 })).resolves.toMatchObject({ exited: false, output: '' });

		fs.writeFileSync(go, '');
		await ended(sessionId!);
		await expect(manage({ action: 'poll', sessionId, timeout: 1_000 })).resolves.toMatchObject({ exited: true, exitCode: 4, output: 'two\n[hint]' });
		await expect(manage({ action: 'poll', sessionId, timeout: 0 })).resolves.toMatchObject({ output: '' });
		await expect(manage({ action: 'log', sessionId, offset: 1, lines: 1 })).resolves.toMatchObject({
			output: { content: 'two', nextOffset: 2, hasMore: true },
		});
		expect(listRuns()[0]).toMatchObject({ id: sessionId, state: 'failed', exitCode: 4, chatId: 'chat-1' });
		expect(sandbox.cleanup).toHaveBeenCalledTimes(1);
	});

	it('is read by a later run of its chat when the app no longer holds it, and by no other chat', async () => {
		const { sessionId } = await run({ command: 'sleep 0.3; echo kept', background: true });
		await ended(sessionId!);
		const others = [{ ...scope, sessionId: 'chat-2' }, { ...scope, source: 'task' as const }];
		for (const other of others) {
			await expect(manage({ action: 'poll', sessionId, timeout: 0 }, other)).rejects.toThrow('not found');
			await expect(manage({ action: 'list' }, other)).resolves.toEqual([]);
		}
		registry.remove(sessionId!);
		await expect(manage({ action: 'log', sessionId })).resolves.toMatchObject({ earlierRun: true, exitCode: 0, output: { content: 'kept\n' } });
		await expect(manage({ action: 'list' })).resolves.toMatchObject([{ sessionId, earlierRun: true }]);
		await expect(manage({ action: 'kill', sessionId })).rejects.toThrow('not found');

		for (const other of others) {
			await expect(manage({ action: 'log', sessionId }, other)).rejects.toThrow('not found');
			await expect(manage({ action: 'list' }, other)).resolves.toEqual([]);
		}
	});

	it('is stopped by a kill, by the user and with its chat', async () => {
		const start = async (from = scope): Promise<string> => (await run({ command: 'exec sleep 30', background: true }, undefined, from)).sessionId!;
		const killed = await start();
		await expect(manage({ action: 'kill', sessionId: killed })).resolves.toEqual({ sessionId: killed, killed: true, signal: 'SIGTERM' });
		await ended(killed);
		expect(registry.get(killed)).toMatchObject({ exitSignal: 'SIGTERM', seen: true });
		await expect(manage({ action: 'kill', sessionId: killed })).resolves.toMatchObject({ killed: false, exited: true });

		const byUser = await start();
		expect(registry.running('chat-1')).toBe(true);
		stopRun(byUser);
		await ended(byUser);
		expect(registry.running('chat-1')).toBe(false);

		const kept = await start({ ...scope, sessionId: 'chat-2' });
		const mine = await start();
		const { child } = registry.get(mine)!;
		const kill = jest.spyOn(process, 'kill');
		registry.terminate('chat-1');
		expect(new Set(kill.mock.calls.map(([pid]) => pid))).toEqual(new Set([-child.pid!]));
		kill.mockRestore();
		expect(registry.get(mine)).toBeUndefined();
		if (child.signalCode === null) await new Promise((resolve) => child.once('exit', resolve));
		expect(child.signalCode).toBe('SIGTERM');
		expect(registry.get(kept)?.exited).toBe(false);
		registry.hush('chat-1');
		expect(registry.running('chat-2')).toBe(true);
		registry.hush('chat-2');
		expect(registry.running('chat-2')).toBe(false);
	});

	it('takes no keys without a terminal but Ctrl+C', async () => {
		const { sessionId } = await run({ command: `${node} 'process.on("SIGINT", () => { console.log("bye"); process.exit(0) }); console.log("up"); setInterval(() => {}, 1000)'`, yieldMs: 0 });
		while (!registry.get(sessionId!)!.output.includes('up')) await new Promise((resolve) => setTimeout(resolve, 5));
		await expect(manage({ action: 'send-keys', sessionId, literal: 'yes' })).rejects.toThrow('pty: true');
		await expect(manage({ action: 'send-keys', sessionId, bytes: 'Ctrl+C' })).resolves.toEqual({ sessionId, sent: 'Ctrl+C' });
		await ended(sessionId!);
		expect(registry.get(sessionId!)!.output).toContain('bye');
		await expect(manage({ action: 'send-keys', sessionId, bytes: 'Enter' })).rejects.toThrow('has exited');
	});
});
