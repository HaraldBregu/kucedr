import path from 'node:path';
import type { Bot, BotStatus } from '../../../shared/bot';
import { AgentChannels } from '../../../shared/ipc_channels_definitions';
import type { MemoryService } from '../../../shared/memory_types';
import { ENDS_ON_EXIT, READS_OWN_MEMORY, terminalPrograms, type TerminalProgram } from '../../../shared/terminal';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { addAssistantMessage, createSessionState, init } from '../../agent/session';
import type { SessionCoordinator } from '../../agent/session/coordinator';
import { startInfo } from '../../agent/session/session_start_info';
import { setSessionTerminal } from '../../agent/session/session_set_terminal';
import { sessionTerminal } from '../../agent/session/session_terminal';
import { codingHarnesses } from '../../coding/harnesses';
import { toError } from '../../ipc/core/error';
import { promptMemory } from '../../memory/prompt';
import { notifyMessage } from '../../notifications/message';
import type { BotTerminal, BotTerminals, TerminalTurn } from '../../terminal/bot';
import { currentWorkspace } from '../../workspaces/current';
import { resolveWorkspace } from '../../workspaces/resolve';
import { sendToWorkspace } from '../../workspaces/send';
import { withinWorkspace } from '../../workspaces/within';
import { checkFolder } from '../folder';
import { noteSession } from '../handoff';
import { botNeeds } from '../needs';
import { noted } from '../noted';
import { botNotes } from '../notes';
import { sessionBot } from '../session';

// How a piece of work ends: with a reply, on an error or because it was stopped, and when.
export type WorkEnd = (reply?: string, error?: string, stopped?: boolean, endedAt?: number) => void;

// What the terminal chats need of the bots' harness.
export interface TerminalHost {
	readonly sessions: SessionCoordinator;
	readonly leaving: () => boolean;
	readonly memory: (botId: string) => MemoryService | undefined;
	// Who the bot is and what kind of session this is; working: the chat was opened for work that is still open.
	readonly role: (bot: Bot, session: string, working: boolean) => string;
	// The bot starts (status given) or ends work in a chat.
	readonly mark: (botId: string, session: string, status?: BotStatus) => void;
	// A turn ended that no work waited for.
	readonly ended: (botId: string, workspaceId: string, session: string, turn: { reply?: string; error?: string; startedAt: number; endedAt: number }) => void;
}

// The bots whose chats are a coding agent's own program in a terminal: what each program starts with, what its turns do, and
// the work handed to such a bot, which opens a chat of its own.
export class TerminalChats {
	// Starts and ends the programs in main; set at startup.
	programs?: BotTerminals;
	// The work a chat was opened for, until it ends: the first message its program has not taken yet, whether its program
	// started, the agent settings it runs with and how the work ends.
	private readonly work = new Map<string, { bot: string; task?: string; started?: boolean; harness?: Bot['harness']; end: WorkEnd }>();
	// The chats whose programs run: the bot's id.
	private readonly open = new Map<string, string>();
	// The chats a stop is closing: a turn that still ends before the program is gone counts for nothing.
	private readonly stopped = new Set<string>();

	constructor(private readonly host: TerminalHost) {}

	// Whether a chat's program runs.
	has(sessionId: string): boolean {
		return this.open.has(sessionId);
	}

	// A chat with a bot set to use a terminal, run by program: what the program starts with, the agent's own session it resumes,
	// the bot's memory and notes as they are now, and what each turn it ends does, as in a coding agent's chat: the turn kept in
	// the chat with the program, a line in the notes every session of the bot shares, and the end of the work the chat was opened
	// for, or for a later turn the end that other bots' triggers wait for.
	async chat(sessionId: string, program: TerminalProgram): Promise<BotTerminal | undefined> {
		const workspace = currentWorkspace();
		const config = { location: path.resolve(workspace.files), workspace };
		const bot = sessionBot(workspace.sessions, sessionId);
		if (!bot?.harness?.terminal) return undefined;
		const memory = this.host.memory(bot.id);
		const recall = async (): Promise<string> => {
			const stored = memory?.getConfig().includeInPrompt ? await memory.read().catch(() => null) : null;
			const remembered = stored ? promptMemory(stored, '') : '';
			return remembered ? `## Memory\nWhat you kept from earlier sessions. Apply it only when relevant.\n${remembered}` : '';
		};
		const remembered = await recall();
		const kept = sessionTerminal(workspace.sessions, sessionId);
		const resume = kept.program === program || !kept.program ? kept.resume : undefined;
		const notes = botNotes(bot);
		// Work handed to the bot is told as such while it is open; a chat opened again later is one with the user.
		const work = this.work.get(sessionId);
		const task = work?.task;
		if (work) delete work.task;
		let last: TerminalTurn | undefined;
		const note = (turn: TerminalTurn, closed: boolean): void => {
			try {
				noteSession(notes, sessionId, { program, asked: turn.asked, reply: turn.reply, closed, ...(turn.resume ? { resume: turn.resume } : {}), ...(turn.transcript ? { transcript: turn.transcript } : {}) });
			} catch {
				// The notes miss this session's line; its turn is kept in the chat.
			}
		};
		this.open.set(sessionId, bot.id);
		return {
			prompt: [
				this.host.role(bot, sessionId, Boolean(work)),
				remembered,
				`## Notes\nEvery session of this bot shares the notes folder ${notes}, whichever coding agent runs it. MEMORY.md there is your index: one short line per note, longer notes in other files of that folder. Read it when it is relevant and keep it up to date with what a later session needs: decisions, progress, open work and where things are. sessions.md there is the app's: one line per session, with where its agent keeps it. Do not edit it.`,
				noted(notes, sessionId, !READS_OWN_MEMORY.has(program)),
			]
				.filter(Boolean)
				.join('\n\n'),
			...(task ? { task } : {}),
			...(resume ? { resume } : {}),
			// A chat keeps the agent it started with; the bot's settings are for its current one, the work's for the agent it runs on.
			...(work?.harness ? { harness: work.harness } : program === bot.harness.id ? { harness: bot.harness } : {}),
			notes,
			memory: async () => [await recall(), noted(notes, sessionId)].filter(Boolean).join('\n\n'),
			ended: (turn) => {
				// What the turn ends is settled at once, before any wait lets a stop, a close or a deletion of the chat come
				// between; a deleted chat keeps nothing more.
				if (botNeeds.delete(sessionId)) sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
				if (!this.open.has(sessionId) || this.stopped.has(sessionId)) return;
				const { asked, reply, startedAt, endedAt, resume: own, error } = turn;
				last = { ...turn, ...((own ?? resume) ? { resume: own ?? resume } : {}) };
				note(last, false);
				// The first turn ends the work the chat was opened for; its program is closed unless a window shows it, and
				// opening the chat again resumes the agent's session. A turn that ended on an error fails it, or the later
				// turn, and is not kept in the chat.
				const handed = this.work.has(sessionId);
				if (handed) this.finish(sessionId, error ? undefined : reply, error, false, endedAt);
				else this.host.ended(bot.id, workspace.id, sessionId, { startedAt, endedAt, ...(error ? { error } : { reply }) });
				// Kept before this returns: the agents daemon then forgets the turn.
				try {
					if (!error) {
						const session = createSessionState();
						init(session, config, { task: asked, message: asked, sessionId }, 'main', this.host.sessions);
						addAssistantMessage(session, reply, []);
						session.lease?.release();
					}
					setSessionTerminal(sessionId, workspace.sessions, { program, ...((own ?? resume) ? { resume: own ?? resume } : {}) });
				} catch (failure) {
					console.warn('[Bot]', 'A reply could not be kept in its chat; its terminal still shows it.', failure);
				} finally {
					if (handed && !this.programs?.watched(sessionId)) this.programs?.close(sessionId);
				}
			},
			// The user opens the chat to answer a program that waits while no window shows it.
			asking: (text) => {
				botNeeds.set(sessionId, text.slice(0, 200));
				sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
				if (!this.programs?.watched(sessionId)) notifyMessage('asking', { bot: bot.name, text: text.slice(0, 200) });
			},
			closed: (code) => {
				if (botNeeds.delete(sessionId)) sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
				this.stopped.delete(sessionId);
				// A deleted chat left the bots' terminal chats already and is not noted again.
				if (this.open.delete(sessionId) && last) note(last, true);
				if (ENDS_ON_EXIT.has(program) && this.work.get(sessionId)?.started && !code) {
					const name = codingHarnesses().find((entry) => entry.info.id === program)?.info.name ?? program;
					this.finish(sessionId, `The ${name} session ended; its work is in its terminal.`);
				} else this.finish(sessionId, undefined, 'The terminal closed before the agent finished.');
			},
		};
	}

	// A terminal bot takes each piece of work handed to it, and each of its own tasks, in a new chat of its own, run by its
	// default agent's program, or the one a background task picked, in main with no window. The program starts with the
	// work as its first message and sends it at once; end settles the work when its first turn ends, or fails it when the
	// program closes first or cannot start.
	start(bot: Bot, sessionId: string, text: string, delegatedBy: string, end: WorkEnd): void {
		const workspace = resolveWorkspace(bot.workspace ?? DEFAULT_WORKSPACE);
		const program = terminalPrograms.find((name) => name === bot.harness?.id);
		this.work.set(sessionId, { bot: bot.id, task: text, ...(bot.harness ? { harness: bot.harness } : {}), end });
		this.host.mark(bot.id, sessionId, { session: sessionId, kind: 'task', task: text.slice(0, 300), since: new Date().toISOString() });
		void withinWorkspace(workspace.id, async () => {
			if (!program) throw new Error(`${bot.harness?.id ?? 'This coding agent'} has no terminal program.`);
			startInfo(workspace.sessions, sessionId, { workspace: workspace.id, bot: bot.id, delegatedBy, program, task: text });
			sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
			if (!this.programs) throw new Error('Terminals are not available.');
			if (bot.folder) checkFolder(bot.folder);
			await this.programs.open(sessionId, program, bot.folder ?? path.resolve(workspace.files));
			// The work was stopped while its program started.
			const work = this.work.get(sessionId);
			if (!work) {
				this.programs.close(sessionId);
				return;
			}
			// A program started without the bot's launch never tells its turns, so the work would never end.
			if (!this.open.has(sessionId)) throw new Error(`The ${program} terminal could not start as this bot.`);
			work.started = true;
		}).catch((error: unknown) => {
			this.programs?.close(sessionId);
			this.finish(sessionId, undefined, toError(error, 'The terminal could not start.').message);
		});
	}

	// The program of a chat ran on while the app was closed: its work goes on, and ends as before.
	resume(botId: string, sessionId: string, end: WorkEnd): void {
		this.work.set(sessionId, { bot: botId, started: true, end });
	}

	// Ends the work a chat was opened for, once, and clears the bot's working mark.
	private finish(sessionId: string, ...ended: Parameters<WorkEnd>): void {
		const work = this.work.get(sessionId);
		if (!work || this.host.leaving()) return;
		this.work.delete(sessionId);
		this.host.mark(work.bot, sessionId);
		work.end(...ended);
	}

	// Ends a chat: the work it was opened for as stopped, so the close does not fail it, then its program.
	stop(sessionId: string): void {
		if (this.open.has(sessionId)) this.stopped.add(sessionId);
		this.finish(sessionId, undefined, undefined, true);
		this.programs?.close(sessionId);
	}

	// Ends every chat of a bot.
	stopBot(botId: string): void {
		for (const [session, id] of this.open) if (id === botId) this.stop(session);
		for (const [session, work] of this.work) if (work.bot === botId) this.stop(session);
	}

	// Ends the programs of the chats opened for work, as the user quits with the bots' work stopped.
	stopWork(): void {
		for (const session of this.work.keys()) this.programs?.close(session);
	}

	// A deleted chat is not noted again.
	forget(sessionId: string): void {
		this.open.delete(sessionId);
		this.stop(sessionId);
	}

	// Whether the chat was opened for work that is still open.
	working(sessionId: string): boolean {
		return this.work.has(sessionId);
	}
}
