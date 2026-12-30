import { superviseProcess } from '../../execution/supervise';
import { executionScope } from '../../execution/scope';
import { commandEnvironment } from '../../execution/environment';
import { QUIET } from '../../execution/quiet';
import { terminateProcessTree } from '../../execution/terminate';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createWriteStream, mkdirSync, statSync, type WriteStream } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { tool } from '../tool';
import { MAX_WAIT_MS, registry, type ProcessSession } from './process';
import { MAX_BYTES, MAX_LINES } from './limit';
import { tail } from './tail';
import type { ExecSandbox } from '../../sandbox';
import type { ExecutionMode } from '../../../../shared/sandbox';
import { approvedGrants } from '../../permissions/approved';
import { resolveExecRoots } from '../../permissions/resolve_exec_roots';
import { namedCredentials } from '../../permissions/named';
import { requireUnrestrictedNetwork } from '../../../privacy/state';
import { SITE_HOST } from '../../../../shared/sites';
import { isSite } from '../../sandbox/site';
import { opened } from '../../sandbox/sites';
import { finishRun, noteOutput, startRun } from '../../../runs';
import { emitOutput } from '../../../events';

interface ExecResult {
	command: string;
	workdir: string;
	roots: string[];
	background: boolean;
	pty: boolean;
	executionMode: ExecutionMode;
	pid?: number;
	sessionId?: string;
	exitCode?: number | null;
	signal?: NodeJS.Signals | null;
	output: string;
	durationMs: number;
	timedOut?: boolean;
	truncated?: boolean;
}

const MAX_LOG_BYTES = 64 * 1024 * 1024;

function shellQuote(value: string): string {
	return `'${value.replaceAll("'", `'\\''`)}'`;
}

const execInputSchema = z.object({
	command: z.string().min(1).describe('Shell command to execute'),
	workdir: z
		.string()
		.min(1)
		.optional()
		.describe(
			'Working directory. Relative paths resolve from the workspace; ~ expands to the user home.'
		),
	additionalRoots: z
		.array(z.string().min(1))
		.optional()
		.describe(
			'Directories outside the workspace the command writes to, workdir included when it needs writes. Relative to workdir. The user is asked unless they trust them. One that does not exist yet is the command\'s to create (mkdir -p); for a new file give its folder.'
		),
	readRoots: z
		.array(z.string().min(1))
		.optional()
		.describe(
			`Directories or single files outside the workspace the command only reads or lists, workdir excepted. Relative to workdir. The user is asked unless they trust them, so give the file when one is enough.${process.platform === 'win32' ? ' Read a single file with more < file or PowerShell: type, copy, findstr and dir need its whole folder.' : ''}`
		),
	allowHosts: z
		.array(
			z
				.string()
				.trim()
				.toLowerCase()
				.regex(SITE_HOST)
				.refine(isSite, 'Name one site, such as example.com, not a whole ending such as com.')
		)
		.max(20)
		.optional()
		.describe(
			'Sites the command reaches, such as example.com (subdomains included). Sites not yet allowed need approval first.'
		),
	env: z.record(z.string(), z.string()).optional(),
	yieldMs: z
		.number()
		.min(0)
		.max(MAX_WAIT_MS)
		.optional()
		.describe(
			`Milliseconds to wait before backgrounding (default 10000, or ${MAX_WAIT_MS} when timeout is set)`
		),
	background: z.boolean().optional().describe('Run in background immediately'),
	timeout: z
		.number()
		.positive()
		.max(86_400)
		.optional()
		.describe('Timeout in seconds (optional, kills process on expiry)'),
	pty: z
		.boolean()
		.optional()
		.describe('Run in a pseudo-terminal (PTY) when available (TTY-required CLIs, coding agents)'),
	elevated: z
		.boolean()
		.optional()
		.describe(
			'Run outside the filesystem sandbox after approval. This does not grant administrator or root privileges.'
		),
});

async function runExec(
	sandbox: ExecSandbox,
	input: z.infer<typeof execInputSchema>,
	abortSignal?: AbortSignal
): Promise<ExecResult> {
	abortSignal?.throwIfAborted();
	requireUnrestrictedNetwork();
	const scope = executionScope.getStore();
	if (!scope) throw new Error('Command execution requires an owning session.');
	const {
		command,
		workdir,
		env: envInput,
		yieldMs: yieldMsInput,
		background: backgroundInput,
		timeout: timeoutInput,
		pty: ptyInput,
		elevated: elevatedInput,
	} = input;

	const roots = resolveExecRoots(input, currentWorkspace().files);
	const cwd = roots[0] ?? resolveUserPath(workdir ?? '.', currentWorkspace().files);
	if (!statSync(cwd, { throwIfNoEntry: false })?.isDirectory())
		throw new Error(`Working directory does not exist: ${cwd}. Create it first from another folder with mkdir -p.`);
	const yieldMs =
		backgroundInput === true ? 0 : (yieldMsInput ?? (timeoutInput === undefined ? 10000 : MAX_WAIT_MS));
	const timeoutMs = timeoutInput === undefined ? undefined : timeoutInput * 1000;
	const startedAt = Date.now();
	const workspaceId = currentWorkspace().id;
	const pty = ptyInput === true && process.platform !== 'win32';
	const env = commandEnvironment(pty ? envInput : { ...QUIET, ...envInput });
	const executionMode: ExecutionMode = elevatedInput === true ? 'host' : 'sandbox';
	const ptyArgs =
		process.platform === 'darwin' ||
		process.platform === 'freebsd' ||
		process.platform === 'openbsd' ||
		process.platform === 'netbsd'
			? ['-q', '/dev/null', process.env.SHELL ?? '/bin/sh', '-lc', command]
			: ['-q', '-e', '-c', command, '/dev/null'];
	const script = ['script', ...ptyArgs].map(shellQuote).join(' ');
	const realPipe = '< <(exec cat 2>/dev/null)';
	const ptyCommand =
		process.platform === 'darwin' ? `/bin/bash -c ${shellQuote(`${script} ${realPipe}`)}` : script;
	const commandId = randomUUID();
	const approved = approvedGrants.getStore() ?? [];
	const wrapped =
		executionMode === 'sandbox'
			? await sandbox.wrap(
					pty ? ptyCommand : command,
					cwd,
					commandId,
					abortSignal,
					approved
				)
			: undefined;
	const spawnCommand = wrapped?.command ?? (pty ? ptyCommand : command);
	const spawnArgs = wrapped?.args ?? [];
	const shell = !wrapped;
	Object.assign(env, wrapped?.env);
	let sandboxCleaned = false;
	const cleanupSandbox = (): void => {
		if (executionMode !== 'sandbox' || sandboxCleaned) return;
		sandboxCleaned = true;
		opened.delete(commandId);
		sandbox.cleanup(commandId);
	};

	const start = (): ChildProcessWithoutNullStreams => {
		try {
			return spawn(spawnCommand, spawnArgs, {
				cwd,
				env,
				shell,
				detached: process.platform !== 'win32',
			});
		} catch (error) {
			cleanupSandbox();
			throw error;
		}
	};
	const child = start();

	superviseProcess(child, abortSignal);
	if (executionMode === 'sandbox') sandbox.track(child);
	registry.track(scope, child);
	child.stdin.on('error', () => undefined);
	// Runs only after the permission check, so these hosts are listed or were approved for this call. A command without its pipes
	// was not started, and ends here.
	if (wrapped && input.allowHosts?.length) opened.set(commandId, input.allowHosts);
	if (!pty) child.stdin.end();
	child.stdout.setEncoding('utf8');
	child.stderr.setEncoding('utf8');
	const logPath = path.join(sandbox.temporaryDirectory, `bash-${scope.sessionId}-${commandId}.log`);
	let log: WriteStream | undefined;
	let output = '';
	let chars = 0;
	let bytes = 0;
	let newlines = 0;
	let timedOut = false;

	const collect = (chunk: string): void => {
		chars += chunk.length;
		bytes += Buffer.byteLength(chunk);
		newlines += chunk.split('\n').length - 1;
		if (!log && (bytes > MAX_BYTES || newlines >= MAX_LINES)) {
			try {
				mkdirSync(sandbox.temporaryDirectory, { recursive: true });
			} catch {
				void 0;
			}
			log = createWriteStream(logPath, { flags: 'wx' });
			log.on('error', () => undefined);
			log.write(output);
		}
		if (bytes <= MAX_LOG_BYTES) log?.write(chunk);
		output = (output + chunk).slice(-MAX_BYTES * 2);
	};
	const shown = (text: string): Pick<ExecResult, 'output' | 'truncated'> => {
		if (!log) return { output: text };
		const cut = tail(text);
		const total = newlines + 1;
		return {
			output: `${cut.content}\n\n[Showing lines ${total - cut.lines + 1}-${total} of ${total}. Full output: ${logPath}]`,
			truncated: true,
		};
	};
	child.stdout.on('data', collect);
	child.stderr.on('data', collect);
	child.once('close', () => log?.end());

	return await new Promise<ExecResult>((resolve, reject) => {
		let settled = false;
		let aborted = false;
		let ownedSession: ProcessSession | undefined;
		let timeoutTimer: NodeJS.Timeout | undefined;
		const yieldTimer = setTimeout(() => {
			if (settled || aborted) return;
			settled = true;

			const sessionId = randomUUID();
			const session = registry.register({
				id: sessionId,
				scope,
				pid: child.pid,
				command,
				workdir: cwd,
				roots: roots.slice(1),
				startedAt,
				executionMode,
				pty,
				output,
				received: chars,
				polled: chars,
				exitCode: undefined,
				exitSignal: undefined,
				exited: false,
				child,
			});
			ownedSession = session;

			const follow = (chunk: string): void => {
				registry.append(session, chunk);
				emitOutput(`script/${sessionId}`, chunk);
				noteOutput(sessionId);
			};
			child.stdout.on('data', follow);
			child.stderr.on('data', follow);
			child.once('close', (exitCode, signal) => {
				if (executionMode === 'sandbox') {
					const before = session.output.length;
					session.output = sandbox.annotate(commandId, session.output, exitCode !== 0);
					session.received += session.output.length - before;
				}
				cleanupSandbox();
				session.exited = true;
				session.exitCode = exitCode;
				session.exitSignal = signal;
				finishRun(sessionId, exitCode, signal);
			});
			startRun(
				{
					id: sessionId,
					command,
					workdir: cwd,
					workspaceId,
					chatId: scope.sessionId,
					source: scope.source,
					startedAt: new Date(startedAt).toISOString(),
				},
				{
					// The user stopped it, which is no reason for its chat to go on.
					stop: () => {
						session.seen = true;
						terminateProcessTree(child);
					},
					output: () => session.output,
				}
			);

			resolve({
				command,
				workdir: cwd,
				roots,
				background: true,
				sessionId,
				pty,
				executionMode,
				pid: child.pid,
				...shown(output),
				durationMs: Date.now() - startedAt,
			});
		}, Math.min(yieldMs, MAX_WAIT_MS - (Date.now() - startedAt)));
		const abort = (): void => {
			aborted = true;
			terminateProcessTree(child);
			if (ownedSession) registry.remove(ownedSession.id);
		};
		abortSignal?.addEventListener('abort', abort, { once: true });
		if (abortSignal?.aborted) abort();

		if (timeoutMs !== undefined) {
			timeoutTimer = setTimeout(() => {
				timedOut = true;
				if (ownedSession) ownedSession.timedOut = true;
				terminateProcessTree(child);
			}, timeoutMs);
		}

		child.on('error', (error) => {
			if (settled) return;
			settled = true;
			if (yieldTimer) clearTimeout(yieldTimer);
			if (timeoutTimer) clearTimeout(timeoutTimer);
			abortSignal?.removeEventListener('abort', abort);
			cleanupSandbox();
			reject(error);
		});
		child.on('close', (exitCode, signal) => {
			if (timeoutTimer) clearTimeout(timeoutTimer);
			abortSignal?.removeEventListener('abort', abort);
			if (settled) return;
			settled = true;
			if (yieldTimer) clearTimeout(yieldTimer);
			if (aborted) {
				cleanupSandbox();
				reject(abortSignal?.reason ?? new Error('Exec cancelled.'));
				return;
			}
			const result = shown(executionMode === 'sandbox' ? sandbox.annotate(commandId, output, exitCode !== 0) : output);
			cleanupSandbox();
			resolve({
				command,
				workdir: cwd,
				roots,
				background: false,
				pty,
				executionMode,
				pid: child.pid,
				exitCode,
				signal,
				...result,
				durationMs: Date.now() - startedAt,
				timedOut: timedOut || undefined,
			});
		});
	});
}

export function execTool(sandbox: ExecSandbox) {
	const configured = tool({
		id: 'bash',
		category: 'core',
		name: 'Execute command',
		description:
			`Run a shell command in a filesystem sandbox. Use it to search (grep, find), list, move or delete files, and to build, test or run programs. Not for file contents: read, edit, write and patch do that, not cat, sed or scripts. Chain related commands in one call. The command may read and write the workspace and the folders the user trusts, and read system and program folders and the toolchain folders of the home folder, such as ~/.nvm, ~/.cargo or ~/.config/git. Every other folder needs the user's approval: list the ones it only reads in readRoots (a workdir outside the workspace counts as one) and the ones it writes in additionalRoots. Saved sign-ins (~/.npmrc, ~/.pypirc, ~/.git-credentials, gcloud, az, supabase and the like) are hidden from the sandbox: for those and for host operations, retry with elevated: true. Use background or yieldMs for long commands, timeout to stop slow ones and pty for CLIs that need a TTY or input; without pty a command gets no input, no colours and no pager. The result holds stdout and stderr as one output, cut to its last ${MAX_LINES} lines or ${MAX_BYTES / 1024} KB; when cut, a notice names the file with the full output, which bash can search.`,
		inputSchema: execInputSchema,
		access: (input) => {
			const [workdir] = resolveExecRoots(input, currentWorkspace().files);
			if (!workdir) return {};
			const exec = (input.additionalRoots ?? []).map((root) => resolveUserPath(root, workdir));
			if (input.elevated === true)
				return { read: [workdir].filter((root) => !exec.includes(root)), exec, folders: true, host: true };
			const read = [workdir, ...(input.readRoots ?? []).map((root) => resolveUserPath(root, workdir))];
			return {
				read: [...read.filter((root) => !exec.includes(root)), ...namedCredentials(input.command, workdir)],
				exec,
				folders: true,
				hosts: input.allowHosts,
			};
		},
		execute: async (input, signal) => {
			// The model already knows the command, workdir and roots it sent; echoing them doubles tokens per call.
			const { command, workdir, roots, pty, executionMode, ...result } = await runExec(sandbox, input, signal);
			if (!result.background) {
				const { background, pid, ...foreground } = result;
				return foreground;
			}
			return result;
		},
	});
	return {
		...configured,
		parseInput(raw: unknown): Record<string, unknown> {
			const input = configured.parseInput(raw);
			if (input.elevated === true && input.env && typeof input.env === 'object' && Object.keys(input.env).length > 0)
				throw new Error('Elevated commands cannot override the environment.');
			if (input.elevated === true) return input;
			const roots = resolveExecRoots(input, currentWorkspace().files);
			const requested = ((input.additionalRoots as string[] | undefined) ?? []).map((root) => resolveUserPath(root, roots[0] ?? currentWorkspace().files));
			const required = sandbox.requiredRoots(requested);
			return required.length > 0
				? { ...input, additionalRoots: [...((input.additionalRoots as string[] | undefined) ?? []), ...required] }
				: input;
		},
	};
}
