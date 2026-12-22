import { executionScope, type ExecutionScope } from '../../execution/scope';
import { terminateProcessTree } from '../../execution/terminate';
import { processTreeAlive } from '../../execution/alive';
import type { ChildProcess } from 'node:child_process';
import { z } from 'zod';
import { tool } from '../tool';
import type { Tool } from '../../types';
import type { ExecutionMode } from '../../../../shared/sandbox';
import { listRuns, readRunLog } from '../../../runs';
import { earlierSummary } from './earlier';
import { ownsRun } from './owns';
import { tail } from './tail';

const MAX_BUFFER = 500_000;
const MAX_FINISHED_SESSIONS = 20;
export const MAX_WAIT_MS = 540_000;

export interface ProcessSession {
	readonly scope: ExecutionScope;
	readonly id: string;
	readonly pid: number | undefined;
	readonly command: string;
	readonly workdir: string;
	readonly roots: readonly string[];
	readonly startedAt: number;
	readonly executionMode: ExecutionMode;
	readonly pty?: boolean;
	received: number;
	polled: number;
	output: string;
	exitCode: number | null | undefined;
	exitSignal: string | null | undefined;
	exited: boolean;
	timedOut?: boolean;
	// The agent knows of its end, so nobody has to tell it.
	seen?: boolean;
	readonly child: ChildProcess;
}

class SessionRegistry {
	private readonly sessions = new Map<string, ProcessSession>();
	private readonly children = new Map<ChildProcess, ExecutionScope>();

	register(session: ProcessSession): ProcessSession {
		const finished = [...this.sessions.values()].filter((existing) => existing.exited &&
			existing.scope.sessionId === session.scope.sessionId);
		for (const stale of finished.slice(0, -MAX_FINISHED_SESSIONS)) this.sessions.delete(stale.id);
		this.sessions.set(session.id, session);
		return session;
	}

	track(scope: ExecutionScope, child: ChildProcess): void {
		for (const previous of this.children.keys()) {
			if (!processTreeAlive(previous)) this.children.delete(previous);
		}
		this.children.set(child, scope);
		child.once('close', () => {
			if (!processTreeAlive(child)) this.children.delete(child);
		});
	}

	terminate(sessionId?: string): void {
		for (const [child, scope] of this.children) {
			if (sessionId !== undefined && scope.sessionId !== sessionId) continue;
			terminateProcessTree(child);
			this.children.delete(child);
		}
		for (const session of this.sessions.values()) {
			if (sessionId !== undefined && session.scope.sessionId !== sessionId) continue;
			if (!session.exited) terminateProcessTree(session.child);
			this.sessions.delete(session.id);
		}
	}

	get(id: string): ProcessSession | undefined {
		return this.sessions.get(id);
	}

	list(): ProcessSession[] {
		const scope = executionScope.getStore();
		if (!scope) throw new Error('Process access requires an owning session.');
		return [...this.sessions.values()].filter((session) => session.scope.ownerId === scope.ownerId &&
			session.scope.source === scope.source && session.scope.sessionId === scope.sessionId);
	}

	owned(id: string): ProcessSession | undefined {
		return this.list().find((session) => session.id === id);
	}

	remove(id: string): boolean {
		return this.sessions.delete(id);
	}

	// Nobody is to be told how the commands end that a chat left running.
	hush(sessionId: string): void {
		for (const session of this.sessions.values()) if (session.scope.sessionId === sessionId) session.seen = true;
	}

	append(session: ProcessSession, chunk: string): void {
		session.received += chunk.length;
		session.output = (session.output + chunk).slice(-MAX_BUFFER);
	}
}

export const registry = new SessionRegistry();

export const SPECIAL_KEYS: Record<string, string> = {
	Enter: '\r',
	Return: '\r',
	Tab: '\t',
	Escape: '\x1b',
	Backspace: '\x7f',
	'Ctrl+C': '\x03',
	'Ctrl+D': '\x04',
	'Ctrl+Z': '\x1a',
	'Ctrl+L': '\x0c',
	Up: '\x1b[A',
	Down: '\x1b[B',
	Right: '\x1b[C',
	Left: '\x1b[D',
};

function sessionSummary(s: ProcessSession) {
	if (s.exited) s.seen = true;
	return {
		sessionId: s.id,
		pid: s.pid,
		command: s.command,
		workdir: s.workdir,
		startedAt: s.startedAt,
		executionMode: s.executionMode,
		exited: s.exited,
		exitCode: s.exitCode,
		exitSignal: s.exitSignal,
		timedOut: s.timedOut,
		outputLength: s.output.length,
	};
}

function paginateLines(
	text: string,
	offset: number,
	lines: number
): { content: string; nextOffset: number; hasMore: boolean } {
	const all = text.split('\n');
	const slice = all.slice(offset, offset + lines);
	return {
		content: slice.join('\n'),
		nextOffset: offset + slice.length,
		hasMore: offset + slice.length < all.length,
	};
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
	signal?.throwIfAborted();
	return new Promise((resolve, reject) => {
		let settled = false;
		const finish = (): void => {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', abort);
			resolve();
		};
		const timer = setTimeout(finish, ms);
		const abort = (): void => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			signal?.removeEventListener('abort', abort);
			reject(signal?.reason ?? new Error('Process wait cancelled.'));
		};
		signal?.addEventListener('abort', abort, { once: true });
		if (signal?.aborted) abort();
	});
}

async function pollUntil(
	session: ProcessSession,
	timeoutMs: number,
	signal?: AbortSignal
): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		signal?.throwIfAborted();
		if (session.exited) return;
		if (session.received !== session.polled) return;
		await sleep(50, signal);
	}
}

const processInputSchema = z.object({
	action: z
		.enum([
			'list',
			'poll',
			'log',
			'write',
			'send-keys',
			'submit',
			'paste',
			'kill',
			'clear',
			'remove',
		])
		.describe('list|poll|log|write|send-keys|submit|paste|kill|clear|remove'),
	sessionId: z.string().optional().describe('Target session (required for all except list).'),
	timeout: z
		.number()
		.optional()
		.describe(`poll: wait up to N ms for new output or exit (max ${MAX_WAIT_MS}).`),
	offset: z
		.number()
		.optional()
		.describe('log: start from this line number (0-based, for pagination).'),
	lines: z.number().optional().describe('log: number of lines to return (default 200).'),
	text: z.string().optional().describe('write/paste: text to send to stdin.'),
	bytes: z
		.string()
		.optional()
		.describe('send-keys: named key or escape sequence (e.g. "Ctrl+C", "Enter", "\\x03").'),
	literal: z.string().optional().describe('send-keys: literal string to write verbatim to stdin.'),
	signal: z.string().optional().describe('kill: signal name (default SIGTERM).'),
});

async function runProcess(
	input: z.infer<typeof processInputSchema>,
	signal?: AbortSignal
): Promise<unknown> {
	signal?.throwIfAborted();
	const { action } = input;

	if (action === 'list') {
		const live = registry.list().map(sessionSummary);
		return [
			...live,
			...listRuns()
				.filter((run) => ownsRun(run) && run.state !== 'running' && !registry.get(run.id))
				.map(earlierSummary),
		];
	}

	const sessionId = input.sessionId;
	if (!sessionId) throw new Error('process: sessionId is required.');
	const session = registry.owned(sessionId);
	if (!session) {
		const run = listRuns().find((entry) => entry.id === sessionId && ownsRun(entry));
		if (run && run.state !== 'running' && (action === 'log' || action === 'poll')) {
			const log = readRunLog(run.id);
			return {
				...earlierSummary(run),
				output:
					action === 'log'
						? paginateLines(log, Math.max(0, input.offset ?? 0), Math.max(1, input.lines ?? 200))
						: tail(log).content,
			};
		}
		throw new Error(`process: session '${sessionId}' not found.`);
	}
	if (session.exited && ['write', 'send-keys', 'submit', 'paste'].includes(action))
		throw new Error(`process ${action}: session '${sessionId}' has exited.`);
	const stdin =
		session.child.stdin && !session.child.stdin.writableEnded && !session.child.stdin.destroyed
			? session.child.stdin
			: null;

	switch (action) {
		case 'poll': {
			const timeoutMs = Math.min(input.timeout ?? 5000, MAX_WAIT_MS);
			await pollUntil(session, timeoutMs, signal);
			const fresh = Math.min(session.received - session.polled, session.output.length);
			session.polled = session.received;
			const cut = tail(fresh > 0 ? session.output.slice(-fresh) : '');
			return {
				...sessionSummary(session),
				output: cut.cut
					? `${cut.content}\n\n[Showing the last ${cut.lines} lines of the new output. Use log for the rest.]`
					: cut.content,
			};
		}

		case 'log': {
			const offset = Math.max(0, input.offset ?? 0);
			const lines = Math.max(1, input.lines ?? 200);
			return {
				...sessionSummary(session),
				output: paginateLines(session.output, offset, lines),
			};
		}

		case 'write': {
			const text = input.text;
			if (text === undefined) throw new Error('process write: text is required.');
			if (!stdin) throw new Error('process write: this session takes no input. Start the command with pty: true.');
			stdin.write(text);
			return { sessionId, written: text.length };
		}

		case 'send-keys': {
			const bytes = input.bytes;
			const literal = input.literal;
			if (bytes === 'Ctrl+C' && !session.pty) {
				terminateProcessTree(session.child, 'SIGINT');
				return { sessionId, sent: bytes };
			}
			if (!stdin) throw new Error('process send-keys: this session takes no input. Start the command with pty: true.');
			if (bytes !== undefined) {
				const resolved =
					(!session.pty && (bytes === 'Enter' || bytes === 'Return') ? '\n' : SPECIAL_KEYS[bytes]) ??
					bytes.replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
				stdin.write(resolved);
				return { sessionId, sent: bytes };
			}
			if (literal !== undefined) {
				stdin.write(literal);
				return { sessionId, sent: literal };
			}
			throw new Error('process send-keys: bytes or literal is required.');
		}

		case 'submit': {
			if (!stdin) throw new Error('process submit: this session takes no input. Start the command with pty: true.');
			stdin.write('\n');
			return { sessionId, submitted: true };
		}

		case 'paste': {
			const text = input.text;
			if (text === undefined) throw new Error('process paste: text is required.');
			if (!stdin) throw new Error('process paste: this session takes no input. Start the command with pty: true.');
			stdin.write(text);
			return { sessionId, pasted: text.length };
		}

		case 'kill': {
			if (session.exited) return { sessionId, killed: false, exited: true };
			const sig = (input.signal ?? 'SIGTERM') as NodeJS.Signals;
			session.seen = true;
			terminateProcessTree(session.child, sig);
			return { sessionId, killed: true, signal: sig };
		}

		case 'clear': {
			session.output = '';
			session.polled = session.received;
			return { sessionId, cleared: true };
		}

		case 'remove': {
			if (!session.exited) terminateProcessTree(session.child);
			registry.remove(sessionId);
			return { sessionId, removed: true };
		}

		default:
			throw new Error(`process: unknown action '${action}'.`);
	}
}

export const processTool: Tool = tool({
	id: 'process',
	category: 'core',
	name: 'Manage process',
	description:
		'Manage commands that bash already started. action list shows the running sessions; poll returns status, completion (including a quiet success) and the output since the last poll; log pages through all of it. write, send-keys, submit and paste give input to a session started with pty: true; kill ends it. Use it instead of starting the same command again.',
	inputSchema: processInputSchema,
	access: ({ action, sessionId }) => {
		const session = sessionId === undefined ? undefined : registry.owned(sessionId);
		if (session?.executionMode === 'sandbox')
			return { exec: [session.workdir, ...session.roots], managed: true };
		if (!session || ['list', 'poll', 'log', 'kill', 'clear', 'remove'].includes(action)) return {};
		return { exec: [session.workdir], host: true };
	},
	execute: runProcess,
});
