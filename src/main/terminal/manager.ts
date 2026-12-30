import type { WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { IPty, IPtyForkOptions, IWindowsPtyForkOptions } from 'node-pty';
import { TerminalChannels } from '../../shared/ipc_channels_definitions';
import {
	printedAt,
	type TerminalCreateRequest,
	type TerminalDataEvent,
	type TerminalExitEvent,
	type TerminalSessionInfo,
} from '../../shared/terminal';
import type { LoggerService } from '../shared';
import { installed } from '../coding/agents/installed';
import { requireUnrestrictedNetwork } from '../privacy/state';
import type { AgentsDaemon } from '../daemon/client';
import type { BotAdopt } from './adopt';
import type { BotLaunch, TerminalLaunch } from './bot';
import type { Pty } from './pty';
import type { EnvironmentManager } from './environment';
import { integrate } from './integrate';
import { removeLeftover } from './leftover';
import { screenText } from './screen';
import { shellWorkspace } from './workspace';
import type { TerminalSession } from './session';
import type { ShellDetector } from './shell';
import { scrub } from '../shield/scrub';
import { runners } from '../tasks/tasks_hook_state';
import { phrase } from '../phrase';

export type PtySpawn = (
	file: string,
	args: string[],
	options: IPtyForkOptions | IWindowsPtyForkOptions
) => IPty;

const maximumSessions = 32;
const outputInterval = 16;
const outputPause = 50;
const outputFlushLength = 64 * 1024;
const forceKillDelay = 3000;
const redrawDelay = 300;
// How much of the end of its output is told of a program that failed.
const lastOutput = 300;
// ponytail: a bot chat replays at most its last MiB of output (string length, not bytes), so a window that opens it later misses
// what came before; a full-screen program shows its screen again from the redraw on attach.
const maximumBuffer = 1024 * 1024;

// What the agents daemon keeps with a bot chat's program, to take it on again after a restart of the app.
interface Kept {
	readonly shell: string;
	readonly args: string[];
	readonly cwd: string;
	readonly createdAt: number;
	readonly session: string;
	readonly launch?: TerminalLaunch;
	readonly workspace?: string;
}

export class PtyManager {
	private readonly sessions = new Map<string, TerminalSession>();
	private adopting: Promise<void> = Promise.resolve();
	private readonly pending = new Map<string, Promise<TerminalSessionInfo>>();
	private readonly ownerCleanup = new Map<number, () => void>();
	private readonly output = new Map<string, { data: string; timer: NodeJS.Timeout }>();
	private stopped = false;
	// Told what a bot chat's program prints, what a window types into it and that no window shows it any more; set at startup.
	printed?: (session: string, data: string) => void;
	typed?: (session: string, data: string) => void;
	left?: (session: string) => void;

	constructor(
		private readonly logger: Pick<LoggerService, 'info' | 'warn' | 'error'>,
		private readonly shellDetector: ShellDetector,
		private readonly environmentManager: EnvironmentManager,
		private readonly spawnPty?: PtySpawn,
		private readonly launch?: BotLaunch,
		// Bot chats' programs, and shells started with a session, run in the agents daemon, so they go on when the app quits;
		// without it they run in main.
		private readonly daemon?: AgentsDaemon,
		private readonly adoptLaunch?: BotAdopt,
		// The daemon an earlier version of the app left running, whose programs are taken on; it starts none.
		private readonly earlier?: AgentsDaemon
	) {}

	get count(): number {
		return this.sessions.size;
	}

	// Starts a terminal for a window, or for main with no window when owner is left out. A bot chat's terminal is known by the
	// chat id: while its program runs, or is being started, a create shows it in this window too instead of starting another;
	// while main is closing it, a create waits for it to go and starts it anew. After shutdown no create starts anything.
	async create(owner: WebContents | undefined, request: TerminalCreateRequest): Promise<TerminalSessionInfo> {
		if (request.session) await this.adopting;
		if (this.stopped) throw new Error(phrase('terminalsClosed'));
		if (request.session !== undefined && request.session !== request.id) {
			throw new Error('A bot chat terminal must use the chat id.');
		}
		const creating = this.pending.get(request.id);
		const running = this.sessions.get(request.id);
		const waiting = creating ?? running?.closing;
		if (waiting && request.session) {
			await waiting.catch(() => undefined);
			return this.create(owner, request);
		}
		if (running?.session && request.session) {
			running.workspace ??= shellWorkspace(request);
			return this.attach(running, owner, request);
		}
		requireUnrestrictedNetwork();
		if (running || creating) {
			throw new Error(`Terminal session already exists: ${request.id}`);
		}
		if (this.sessions.size + this.pending.size >= maximumSessions) {
			throw new Error(phrase('terminalLimit', { maximumSessions }));
		}
		let left = false;
		const onNavigation = (_event: Electron.Event, _url: string, isSameDocument: boolean, isMainFrame: boolean): void => {
			if (isMainFrame && !isSameDocument) left = true;
		};
		if (!request.session) owner?.on('did-start-navigation', onNavigation);
		const spawned = this.spawn(owner, request, () => left || owner?.isDestroyed() === true);
		this.pending.set(request.id, spawned);
		try {
			return await spawned;
		} finally {
			this.pending.delete(request.id);
			owner?.removeListener('did-start-navigation', onNavigation);
		}
	}

	write(ownerId: number, id: string, data: string): boolean {
		const session = this.viewedSession(ownerId, id);
		if (!session || session.exited) return false;
		session.process.write(data);
		if (session.session) this.typed?.(id, data);
		return true;
	}

	// Types into a bot chat's program from main, whatever window shows it. paste: as one paste where the program takes one, so it
	// does not read a line break in it as Enter; a control character in it could end the paste early and is left out.
	type(id: string, data: string, paste = false): boolean {
		const session = this.sessions.get(id);
		if (!session?.session || session.exited || session.closing) return false;
		const { buffer = '', modes, process } = session;
		const [on, off] = ['h', 'l'].map((state) => buffer.lastIndexOf(`\x1b[?2004${state}`));
		const takes = on === off ? modes?.get('2004') === 'h' : on > off;
		// eslint-disable-next-line no-control-regex
		const text = data.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
		process.write(!paste ? data : takes ? `\x1b[200~${text}\x1b[201~` : text.replace(/\s*\n\s*|\t/g, ' '));
		return true;
	}

	// What a bot chat's terminal shows now, as text; nothing when its program does not run.
	async screen(id: string): Promise<string | undefined> {
		const session = this.sessions.get(id);
		if (session?.buffer === undefined) return undefined;
		const { cols, rows, process, modes } = session;
		// Once the start of its output is gone, what is left may lack parts of the screen; a change of size makes a program draw it whole.
		if (modes?.size)
			for (const height of [rows + 1, rows]) {
				process.resize(cols, height);
				await new Promise((resolve) => setTimeout(resolve, redrawDelay));
				if (session.exited) return undefined;
			}
		this.flush(session);
		return screenText(this.replay(session), cols, rows);
	}

	// All of a bot chat's output that is kept, the modes set by what is lost first.
	private replay(session: TerminalSession): string {
		return [...(session.modes ?? [])].map(([mode, state]) => `\x1b[?${mode}${state}`).join('') + (session.buffer ?? '');
	}

	resize(ownerId: number, id: string, cols: number, rows: number): boolean {
		const session = this.viewedSession(ownerId, id);
		if (!session || session.exited) return false;
		if (session.cols !== cols || session.rows !== rows) this.size(session, cols, rows);
		return true;
	}

	// Gives a program another size, noted after the output it printed until then.
	private size(session: TerminalSession, cols: number, rows: number): void {
		this.flush(session);
		if (session.buffer) session.buffer += printedAt(session.cols, session.rows);
		session.process.resize(cols, rows);
		session.cols = cols;
		session.rows = rows;
	}

	// Ends a session's program for a window that shows it, a bot chat's too, or for any when none does, as it lists those it has not
	// shown since its start; the other windows get its exit when it goes.
	kill(ownerId: number, id: string): boolean {
		const session = this.sessions.get(id)?.viewers.size ? this.viewedSession(ownerId, id) : this.sessions.get(id);
		if (!session) return false;
		const others = [...session.viewers].filter((viewer) => viewer.id !== ownerId);
		this.remove(session);
		this.end(session, (event) => this.sendExit(others, { id, ...event }));
		return true;
	}

	// Ends a session from main, whichever windows show it, and one still being started once it has started; they get its exit
	// when it goes.
	close(id: string): void {
		void this.pending.get(id)?.then(
			() => this.close(id),
			() => undefined
		);
		const session = this.sessions.get(id);
		if (session) session.closing ??= new Promise<void>((resolve) => this.end(session, () => resolve()));
	}

	// Ends the shells of a workspace that is removed, with those the agents daemon kept from an earlier start of the app.
	async closeWorkspace(workspace: string): Promise<void> {
		await this.adopting;
		await Promise.allSettled(this.pending.values());
		for (const session of this.sessions.values()) if (session.workspace === workspace) this.close(session.id);
	}

	// A window stops showing a bot chat; a create shows it there again.
	detach(viewerId: number, id: string): void {
		const session = this.sessions.get(id);
		const viewer = session?.session ? this.viewer(session, viewerId) : undefined;
		if (!session || !viewer) return;
		session.viewers.delete(viewer);
		this.untrackOwner(viewerId);
		if (!session.viewers.size) this.left?.(id);
	}

	shells(ownerId: number): boolean {
		return [...this.sessions.values()].some((session) => !session.session && this.viewer(session, ownerId));
	}

	// Whether a window shows the session: any, or the one given.
	watched(id: string, viewerId?: number): boolean {
		return [...(this.sessions.get(id)?.viewers ?? [])].some((viewer) => !viewer.isDestroyed() && (viewerId ?? viewer.id) === viewer.id);
	}

	// Ends every program, and those still being started once they have started; no create starts one after it. The programs
	// the agents daemon runs go on, with what their launch set up for them.
	shutdown(): void {
		this.stopped = true;
		for (const id of this.pending.keys()) this.close(id);
		for (const session of [...this.sessions.values()]) {
			this.remove(session, undefined, session.held && !session.closing);
			if (!session.held) this.end(session);
		}
		this.daemon?.disconnect();
		this.earlier?.disconnect();
	}

	// Takes on the bot chats' programs the agents daemon runs from an earlier start of the app, as main's with no window, once
	// the app is ready; a create for one of their chats waits for it. locked: the chats cannot be read, so the daemon keeps what the
	// bots' programs tell, and that they exited, for the next start.
	adopt(ready: Promise<unknown>, locked = false): Promise<void> {
		this.adopting = ready.then(async () => {
			let known = !locked;
			for (const daemon of [this.earlier, this.daemon])
				await (daemon &&
					this.takeOn(daemon, locked).catch((error: unknown) => {
						known = false;
						this.logger.warn('PtyManager', 'The agents daemon is not available', error);
					}));
			if (known) removeLeftover();
		});
		return this.adopting;
	}

	private async takeOn(daemon: AgentsDaemon, locked: boolean): Promise<void> {
		if (!(await daemon.runs())) return;
		const ptys = await daemon.connect();
		// Heard from now on, so none is missed while another is set up.
		const held = ptys.map((item) => ({ item, kept: item.meta as Kept, process: daemon.pty(item.id, item.pid) }));
		for (const { item, kept, process } of held) {
			const untold = locked && kept.launch;
			const dispose = kept.launch && !untold ? await this.adoptLaunch?.(kept.launch, daemon.port).catch(() => undefined) : undefined;
			const session = this.hold({
				id: kept.session,
				shell: kept.shell,
				args: kept.args,
				cwd: kept.cwd,
				cols: item.cols,
				rows: item.rows,
				process,
				createdAt: kept.createdAt,
				session: kept.session,
				...(kept.workspace ? { workspace: kept.workspace } : {}),
				dispose,
				held: true,
				buffer: scrub(item.buffer),
			});
			item.buffer = '';
			// The daemon tells again what is not answered, and an exit nobody hears.
			if (untold) {
				runners.set(untold.id, () => new Promise(() => undefined));
				session.exitSubscription?.dispose();
			}
			this.logger.info('PtyManager', `Took on terminal ${kept.session} from the agents daemon`, { pid: item.pid });
		}
	}

	private async spawn(owner: WebContents | undefined, request: TerminalCreateRequest, gone: () => boolean): Promise<TerminalSessionInfo> {
		const own = this.shellDetector.detect();
		let environment = await this.environmentManager.get(own.executable);
		const shell = (request.shell && this.shellDetector.list().find((item) => this.shellDetector.name(item) === request.shell)) || own;
		const cwd = this.resolveCwd(request.cwd);
		const program = request.program ? installed(request.program, environment.PATH) : undefined;
		const folder = program && globalThis.process.platform !== 'win32' ? path.dirname(program) : undefined;
		if (folder && !environment.PATH?.split(path.delimiter).includes(folder)) environment = { ...environment, PATH: [folder, environment.PATH].filter(Boolean).join(path.delimiter) };
		const daemon = request.session
			? await this.daemon?.connect().then(
					() => this.daemon,
					(error: unknown) => void this.logger.warn('PtyManager', 'The agents daemon is not available', error)
				)
			: undefined;
		const bot = request.program && request.session ? await this.launch?.(request.program, request.session, environment, daemon?.port) : undefined;
		if (request.program && request.session && !bot) throw new Error(phrase('terminalBotMissing'));
		const marks = program ? undefined : integrate(shell, environment);
		const detectedShell = program ? { executable: program, args: bot?.args ?? [] } : { executable: shell.executable, args: marks?.args ?? [] };
		const createdAt = Date.now();
		const workspace = shellWorkspace(request);
		let process: Pty;
		try {
			const spawnPty = daemon ? undefined : (this.spawnPty ?? (await import('node-pty')).spawn);
			if (gone()) throw new Error(phrase('terminalWindowGone'));
			const options = { name: 'xterm-256color', cols: request.cols, rows: request.rows, cwd, env: { ...environment, ...bot?.env, ...marks?.env } };
			if (daemon) {
				const kept: Kept = { shell: detectedShell.executable, args: detectedShell.args, cwd, createdAt, session: request.id, ...(bot?.launch ? { launch: bot.launch } : {}), ...(workspace ? { workspace } : {}) };
				// An id of its own for each program: one closed for a restart of its chat may still be ending.
				process = await daemon.spawn(randomUUID(), detectedShell.executable, detectedShell.args, options, kept, bot?.launch);
			} else process = spawnPty!(detectedShell.executable, detectedShell.args, options);
		} catch (error) {
			const message = phrase('terminalStart', { executable: detectedShell.executable, value: error instanceof Error ? error.message : String(error) });
			bot?.dispose(undefined, message);
			throw new Error(message, { cause: error });
		}

		const session = this.hold({
			id: request.id,
			shell: detectedShell.executable,
			args: detectedShell.args,
			cwd,
			cols: request.cols,
			rows: request.rows,
			process,
			createdAt,
			owner,
			...(request.session ? { session: request.session } : {}),
			...(workspace ? { workspace } : {}),
			...(bot ? { dispose: bot.dispose } : {}),
			held: Boolean(daemon),
		});
		this.logger.info('PtyManager', `Started terminal ${session.id}`, {
			shell: session.shell,
			cwd: session.cwd,
			pid: session.process.pid,
		});

		return this.info(session);
	}

	// Keeps a started program as a session, its output and exit going to the windows that show it.
	private hold(fields: {
		readonly id: string;
		readonly shell: string;
		readonly args: string[];
		readonly cwd: string;
		readonly cols: number;
		readonly rows: number;
		readonly process: Pty;
		readonly createdAt: number;
		readonly owner?: WebContents;
		readonly session?: string;
		readonly workspace?: string;
		readonly dispose?: (code?: number, last?: string) => void;
		readonly held: boolean;
		readonly buffer?: string;
	}): TerminalSession {
		const { owner, process, buffer = '', ...rest } = fields;
		const session = {} as TerminalSession;
		Object.assign(session, {
			...rest,
			process,
			exited: false,
			viewers: new Set(owner ? [owner] : []),
			...(fields.session ? { buffer, modes: new Map<string, string>() } : {}),
		});
		session.dataSubscription = process.onData((data) => this.sendData(session, data));
		session.exitSubscription = process.onExit((event) => this.handleExit(session, event));
		this.sessions.set(session.id, session);
		if (owner) this.trackOwner(owner);
		return session;
	}

	// Shows a running bot chat in one more window, or in none when main asks. Its held-back output goes out first and the window
	// joins in the same step, so the replay has all output until now and the window gets the rest as it comes, nothing twice;
	// the modes set by output the buffer has lost come first. The program then redraws for the window; node-pty signals it only when the size
	// changes, so an unchanged size is changed and set back.
	private attach(session: TerminalSession, owner: WebContents | undefined, request: TerminalCreateRequest): TerminalSessionInfo {
		if (owner?.isDestroyed()) throw new Error(phrase('terminalWindowGone'));
		this.flush(session);
		if (!owner) return { ...this.info(session), replay: this.replay(session) };
		session.viewers.add(owner);
		this.trackOwner(owner);
		const { cols, rows } = request;
		if (session.cols === cols && session.rows === rows) {
			session.process.resize(cols, rows > 1 ? rows - 1 : rows + 1);
			session.process.resize(cols, rows);
		} else this.size(session, cols, rows);
		return { ...this.info(session), replay: this.replay(session) };
	}

	private info(session: TerminalSession): TerminalSessionInfo {
		return {
			id: session.id,
			shell: session.shell,
			cwd: session.cwd,
			cols: session.cols,
			rows: session.rows,
			createdAt: session.createdAt,
			host: hostname(),
		};
	}

	private viewer(session: TerminalSession, ownerId: number): WebContents | undefined {
		return [...session.viewers].find((viewer) => viewer.id === ownerId);
	}

	private viewedSession(ownerId: number, id: string): TerminalSession | undefined {
		const session = this.sessions.get(id);
		if (session && !this.viewer(session, ownerId)) {
			throw new Error(phrase('terminalOtherWindow'));
		}
		return session;
	}

	private resolveCwd(requested?: string): string {
		const cwd = requested ?? homedir();
		if (!path.isAbsolute(cwd)) throw new Error('Terminal working directory must be absolute.');
		try {
			if (!statSync(cwd).isDirectory()) throw new Error(phrase('terminalNotFolder'));
		} catch {
			throw new Error(phrase('terminalFolderMissing', { cwd }));
		}
		return cwd;
	}

	private sendData(session: TerminalSession, data: string): void {
		const pending = this.output.get(session.id);
		if (pending) {
			pending.data += data;
			if (pending.data.length >= outputFlushLength) this.flush(session);
			return;
		}
		const wait = Date.now() - (session.flushed ?? 0) < outputPause ? outputInterval * 2 : outputInterval;
		const timer = setTimeout(() => {
			session.flushed = Date.now();
			this.flush(session);
		}, wait);
		this.output.set(session.id, { data, timer });
	}

	private flush(session: TerminalSession): void {
		const pending = this.output.get(session.id);
		if (!pending) return;
		clearTimeout(pending.timer);
		this.output.delete(session.id);
		const data = scrub(pending.data);
		if (this.sessions.get(session.id) !== session) return;
		if (session.buffer !== undefined) {
			session.buffer += data;
			const cut = session.buffer.length > maximumBuffer ? session.buffer.length - maximumBuffer * 0.75 : 0;
			if (cut > 0) {
				// At a line, or else at a sequence, so the replay does not start inside one; the modes set in what goes are kept.
				// ponytail: with neither after the cut, it cuts where it is.
				const line = session.buffer.indexOf('\n', cut);
				const start = line === -1 ? session.buffer.indexOf('\x1b', cut) : line + 1;
				const keep = start === -1 ? cut : start;
				// eslint-disable-next-line no-control-regex
				for (const [, modes, state] of session.buffer.slice(0, keep).matchAll(/\x1b\[\?([\d;]+)([hl])/g)) {
					for (const mode of modes.split(';')) {
						session.modes?.delete(mode);
						session.modes?.set(mode, state);
					}
				}
				session.buffer = session.buffer.slice(keep);
			}
			this.printed?.(session.id, data);
		}
		const event: TerminalDataEvent = { id: session.id, data };
		for (const viewer of session.viewers) {
			if (viewer.isDestroyed()) continue;
			try {
				viewer.send(TerminalChannels.data, event);
			} catch (error) {
				this.logger.warn('PtyManager', `Unable to deliver output for terminal ${session.id}`, error);
			}
		}
	}

	private sendExit(viewers: Iterable<WebContents>, payload: TerminalExitEvent): void {
		for (const viewer of viewers) {
			if (viewer.isDestroyed()) continue;
			try {
				viewer.send(TerminalChannels.exit, payload);
			} catch (error) {
				this.logger.warn('PtyManager', `Unable to deliver exit for terminal ${payload.id}`, error);
			}
		}
	}

	private handleExit(
		session: TerminalSession,
		event: { readonly exitCode: number; readonly signal?: number }
	): void {
		if (this.sessions.get(session.id) !== session) return;
		this.flush(session);
		this.sendExit(session.viewers, { id: session.id, ...event });
		this.remove(session, event.signal ? -1 : event.exitCode);
		this.logger.info('PtyManager', `Terminal ${session.id} exited`, event);
	}

	// Ends a program, by force when it has not gone after a while; exited hears it go.
	private end(
		session: TerminalSession,
		exited?: (event: { readonly exitCode: number; readonly signal?: number }) => void
	): void {
		let gone = false;
		session.process.onExit((event) => {
			gone = true;
			exited?.(event);
		});
		try {
			session.process.kill();
		} catch (error) {
			this.logger.warn('PtyManager', `Failed to terminate terminal ${session.id}`, error);
		}
		setTimeout(() => {
			if (gone || process.platform === 'win32') return;
			try {
				session.process.kill('SIGKILL');
			} catch (error) {
				this.logger.warn('PtyManager', `Failed to force-stop terminal ${session.id}`, error);
			}
		}, forceKillDelay).unref();
	}

	// code: the program's exit code when it exited by itself, -1 for a signal. kept: the program runs on in the agents daemon,
	// and what its launch set up stays.
	private remove(session: TerminalSession, code?: number, kept = false): void {
		session.exited = true;
		this.sessions.delete(session.id);
		clearTimeout(this.output.get(session.id)?.timer);
		this.output.delete(session.id);
		session.dataSubscription.dispose();
		session.exitSubscription?.dispose();
		// A program moves the cursor where a space would be.
		const last = stripVTControlCharacters((session.buffer ?? '').replaceAll('\x1b', ' \x1b')).replace(/[\s\p{Cc}]+/gu, ' ');
		if (!kept) session.dispose?.(code, code && code > 0 ? last.trim().slice(-lastOutput) : undefined);
		for (const viewer of session.viewers) this.untrackOwner(viewer.id);
	}

	// A window that closed, reloaded or crashed: the shells it started end with it; a bot chat's program, unless nobody uses it,
	// and a shell started with a session run on.
	private leave(ownerId: number): void {
		for (const session of [...this.sessions.values()]) {
			const viewer = this.viewer(session, ownerId);
			if (!viewer) continue;
			if (session.session) {
				session.viewers.delete(viewer);
				if (!session.viewers.size) this.left?.(session.id);
			} else this.kill(ownerId, session.id);
		}
		this.untrackOwner(ownerId);
	}

	private trackOwner(owner: WebContents): void {
		if (this.ownerCleanup.has(owner.id)) return;
		const onDestroyed = (): void => this.leave(owner.id);
		const onRenderProcessGone = (): void => this.leave(owner.id);
		const onNavigation = (
			_event: Electron.Event,
			_url: string,
			isSameDocument: boolean,
			isMainFrame: boolean
		): void => {
			if (isMainFrame && !isSameDocument) this.leave(owner.id);
		};
		owner.once('destroyed', onDestroyed);
		owner.on('render-process-gone', onRenderProcessGone);
		owner.on('did-start-navigation', onNavigation);
		this.ownerCleanup.set(owner.id, () => {
			owner.removeListener('destroyed', onDestroyed);
			owner.removeListener('render-process-gone', onRenderProcessGone);
			owner.removeListener('did-start-navigation', onNavigation);
		});
	}

	private untrackOwner(ownerId: number): void {
		if ([...this.sessions.values()].some((session) => this.viewer(session, ownerId))) return;
		this.ownerCleanup.get(ownerId)?.();
		this.ownerCleanup.delete(ownerId);
	}
}
