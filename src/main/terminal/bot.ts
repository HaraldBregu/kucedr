import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Bot } from '../../shared/bot';
import type { TerminalProgram } from '../../shared/terminal';
import { clineSessions } from '../shared/cline_sessions';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { currentWorkspace } from '../workspaces/current';
import { endLaunch } from './end';
import { handed } from './handed';
import { kept } from './kept';
import { listenTurns } from './listen';
import { marked } from './marked';
import { commandVersion } from '../coding/command';
import { compareVersions } from '../plugins/plugins_version_compare';
import { opencodePlugin } from './opencode';
import { piExtension } from './pi';
import { saved } from './saved';
import { hookUrl, TERMINAL_HOOK_PREFIX } from '../../shared/hook';
import { launchFile } from './launch';

// environment: the one the program runs with; env: added to it. port: where the agents daemon that runs it takes its hooks,
// else the app does. dispose takes the program's exit code when it exited by itself, -1 when a signal ended it. open: whether
// work handed to the chat goes on. launch: what its turns are heard by, kept with a program the agents daemon runs.
export type BotLaunch = (
	program: TerminalProgram,
	session: string,
	environment: Readonly<Record<string, string | undefined>>,
	port?: number
) => Promise<{ readonly args: string[]; readonly env?: Record<string, string>; readonly dispose: (code?: number) => void; readonly open?: () => boolean; readonly launch?: TerminalLaunch } | undefined>;

// A bot chat's program as launched: the id and token its hooks reach the app with, the bot's workspace, the agent's session
// it resumed, the task it started with, the CODEX_HOME it runs with, or where Cline keeps its sessions, and when it started.
export interface TerminalLaunch {
	readonly id: string;
	readonly token: string;
	readonly program: TerminalProgram;
	readonly session: string;
	readonly workspace: string;
	readonly resume?: string;
	readonly task?: string;
	readonly home?: string;
	readonly startedAt?: number;
}

// A turn the program ended; resume is the id of its own session, which it is started with again when the chat opens,
// transcript the file the program keeps that session in, when it says; error: the turn ended on an error, such as a usage
// limit, in place of a reply.
export interface TerminalTurn {
	readonly asked: string;
	readonly reply: string;
	readonly startedAt: number;
	readonly endedAt: number;
	readonly resume?: string;
	readonly transcript?: string;
	readonly error?: string;
}

// A bot's terminal chat as the agent sets it up.
// prompt: who the bot is and what kind of session this is, for the program's system prompt.
// task: the first message the program starts with and sends at once, when the chat was opened for work handed to the bot.
// notes: the folder of notes every session of the bot shares, whatever program runs it; memory() is their text as it is now.
// ended: a turn the program ended; asking: the program waits for a person, such as on a permission it asks for, with what
// it says, or no longer does when it says nothing; closed: the program is gone, whether it ended or was ended, with its exit
// code when it exited by itself. open: whether the work the chat was opened for goes on; stopped: the user stopped it.
export interface BotTerminal {
	readonly prompt: string;
	readonly task?: string;
	readonly resume?: string;
	readonly harness?: Bot['harness'];
	readonly notes: string;
	readonly memory: () => Promise<string>;
	readonly ended: (turn: TerminalTurn) => void;
	readonly asking: (text?: string) => void;
	readonly open: () => boolean;
	readonly stopped: () => void;
	readonly closed: (code?: number) => void;
}

export type BotTerminalOf = (session: string, program: TerminalProgram) => Promise<BotTerminal | undefined>;

// What the agent asks of the terminals, set at startup: start a bot chat's program in main, with no window, inside the bot's
// workspace scope; end it; and whether a window shows it, any or the one given by its web contents. adopt takes on the programs
// that ran on in the agents daemon while the app was closed, which keeps what they tell for the next start when locked, since
// the chats cannot be read; ready: what they did meanwhile can be told, and is told by its end.
export interface BotTerminals {
	open(session: string, program: TerminalProgram, cwd: string): Promise<void>;
	close(session: string): void;
	watched(session: string, viewerId?: number): boolean;
	adopt(locked: boolean): Promise<void>;
	ready(): Promise<void>;
}

// A bot's terminal chat: its agent's own program starts as the bot, with the bot's prompt and, on the bot's default
// program, its model, effort and permissions; when the chat was opened for work handed to the bot, with that task as its
// first message, behind a fixed first line, sent at once. Every session of the bot shares its notes folder, whatever
// program runs it: Claude Code keeps its auto memory there, the others are told in their prompt to keep MEMORY.md. Claude
// Code, Codex, Pi and OpenCode tell the app each turn they end, or end on an error, through the server Tasks uses for its
// webhooks, with a token of the launch's own: Claude Code from its UserPromptSubmit, Stop and StopFailure hooks and Codex
// from its notify program, with curl reading the token from a file only the user can read, Pi from an extension (see pi.ts)
// and OpenCode from a plugin (see opencode.ts) with it in their environment. A Stop of Claude Code's while a subagent or
// workflow of its works ends no turn: the Stop after that work wakes it does. Codex tells no turn that fails or that the
// user stops, so for handed work its session's file is read (see listen.ts); the others tell a stop as Claude Code's
// Interrupt hook does. Claude Code, Pi and OpenCode also tell when they wait for a permission: Claude Code from its
// Notification hook. Claude Code, Pi and OpenCode also get the notes again before a message when another session has
// changed them, and a resumed Claude Code session before its first. Claude Code, Codex and OpenCode resume the chat's own
// session of their agent; Pi keeps one session per chat, under the chat's id.
// ponytail: Codex runs a project's hooks only once they are trusted, so its chats get the notes when they start or resume.
// ponytail: the prompt, with the bot's memory and notes in it, is still on the command line, where other processes can read it.
// ponytail: Cline reports no turns, since its hooks cannot be set per launch in 3.0.76 (it reads its --hooks-dir nowhere): work
// handed to a bot on Cline runs once, without Cline's TUI, and ends when its program exits, with the answer from the session it
// saved; each of its chats starts anew.
export function botLaunch(terminal: BotTerminalOf): BotLaunch {
	return async (program, session, environment, port): ReturnType<BotLaunch> => {
		const bot = await terminal(session, program);
		if (!bot) return undefined;
		const id = `${TERMINAL_HOOK_PREFIX}${randomUUID()}`;
		// curl reads the token from a file only this user can read, so it is on no command line and in no environment.
		const header = launchFile(id, 'header');
		// Codex keeps its sessions under the CODEX_HOME it runs with, which can come from the user's shell, as Cline's folders can.
		const home = program === 'cline' ? clineSessions(environment) : environment.CODEX_HOME;
		const startedAt = Date.now();
		const dispose = endLaunch({ id, program, session, task: bot.task, home, startedAt }, bot);
		try {
			const { modelId, effort, toolMode, plan } = bot.harness ?? {};
			const first = bot.task ? handed(bot.task) : undefined;
			const task = first ? [first] : [];
			const mark = `kucedr-chat-${session}`;
			const resume =
				bot.resume &&
				(program === 'codex'
					? marked(mark, home)?.id
					: (program === 'claude' && saved(bot.resume)) || (program === 'opencode' && kept(bot.resume, environment))
						? bot.resume
						: undefined);
			const token = randomBytes(24).toString('hex');
			const launch: TerminalLaunch = {
				id,
				token,
				program,
				session,
				workspace: currentWorkspace().id,
				...(resume ? { resume } : {}),
				...(bot.task ? { task: bot.task } : {}),
				...(home ? { home } : {}),
				startedAt,
			};
			if (program === 'cline') {
				// Cline's models are "provider/model", as its SDK run takes them.
				const [provider, ...model] = (modelId ?? '').split('/');
				return {
					args: [
						// With a task Cline runs it without its TUI and exits, which ends the work.
						...(bot.task ? [] : ['-i']),
						...(model.length ? ['-P', provider, '-m', model.join('/')] : modelId ? ['-m', modelId] : []),
						// Cline's efforts are none and low to xhigh.
						...(effort ? ['--thinking', effort === 'off' ? 'none' : effort === 'minimal' ? 'low' : effort === 'max' ? 'xhigh' : effort] : []),
						...(plan ? ['--plan'] : []),
						'--auto-approve', String(toolMode === 'auto'),
						// It replaces Cline's own system prompt, as the SDK run does.
						'-s', `${bot.prompt}\n\n(${mark})`,
						...task,
					],
					dispose,
					open: bot.open,
					launch,
				};
			}
			// A resumed Claude Code session holds the notes as they were when it last ran, so its first message gets them anew.
			const known = program === 'claude' && resume ? undefined : await bot.memory();
			listenTurns(launch, bot, known);
			const url = hookUrl(port ?? (await serveHooks(hookRun)), id);
			if (program === 'pi')
				return {
					args: [
						'--append-system-prompt', bot.prompt,
						// Pi opens the chat's own session by the chat's id, and makes it the first time.
						'--session-id', session,
						...(modelId ? ['--model', modelId] : []),
						// Pi takes every effort and fits it to the model.
						...(effort ? ['--thinking', effort] : []),
						// Pi has no permission or plan modes: in plan it gets only its read-only tools, and short of auto its
						// extension asks before any other.
						...(plan ? ['--tools', 'read,grep,find,ls'] : []),
						'-e', piExtension(),
						...task,
					],
					env: { KUCEDR_TERMINAL_HOOK: url, KUCEDR_TERMINAL_TOKEN: token, ...(!plan && toolMode !== 'auto' ? { KUCEDR_TERMINAL_ASK: '1' } : {}) },
					dispose,
					open: bot.open,
					launch,
				};
			if (program === 'opencode') {
				const plugin = pathToFileURL(opencodePlugin()).href;
				// OpenCode reads the bot's prompt as instructions before every request, from a file only this user can read.
				const instructions = launchFile(id, 'md');
				writeFileSync(instructions, bot.prompt, { mode: 0o600 });
				const agent = plan ? 'plan' : 'build';
				return {
					args: [
						...(resume ? ['--session', resume] : []),
						...(modelId ? ['--model', modelId] : []),
						...(plan ? ['--agent', agent] : []),
						// OpenCode sends its --prompt at once, in a new session.
						...(first ? ['--prompt', first] : []),
					],
					env: {
						KUCEDR_TERMINAL_HOOK: url,
						KUCEDR_TERMINAL_TOKEN: token,
						OPENCODE_CONFIG_CONTENT: JSON.stringify({
							instructions: [instructions],
							plugin: [plugin],
							// OpenCode takes an effort as the variant of its agent's model, and only of that model.
							...(modelId && effort ? { agent: { [agent]: { model: modelId, variant: effort === 'off' ? 'none' : effort } } } : {}),
							// OpenCode asks only before folders outside the project unless told: short of auto it asks before what
							// changes or runs something, and the notes folder is the bot's own.
							permission:
								toolMode === 'auto' && !plan
									? { '*': 'allow' }
									: { ...(plan ? {} : { edit: 'ask', bash: 'ask', webfetch: 'ask', websearch: 'ask' }), external_directory: { [`${bot.notes}/*`]: 'allow' } },
						}),
					},
					dispose,
					open: bot.open,
					launch,
				};
			}
			mkdirSync(path.dirname(header), { recursive: true });
			writeFileSync(header, `Authorization: Bearer ${token}\n`, { mode: 0o600 });
			const curl = ['curl', '-s', '-m', '5', '-H', `@${header}`, '-H', 'Content-Type: application/json', '-X', 'POST', url];
			if (program === 'codex')
				return {
					args: [
						...(resume ? ['resume', resume] : []),
						...(modelId ? ['-m', modelId] : []),
						...(effort ? ['-c', `model_reasoning_effort=${JSON.stringify(effort === 'off' ? 'none' : effort)}`] : []),
						...(plan ? ['-s', 'read-only'] : toolMode === 'auto' ? ['-a', 'never', '-s', 'workspace-write'] : []),
						'--add-dir', bot.notes,
						'-c', `developer_instructions=${JSON.stringify(`${bot.prompt}\n\n(${mark})`)}`, '-c', `notify=${JSON.stringify([...curl, '-d'])}`,
						...task,
					],
					dispose,
					open: bot.open,
					launch,
				};
			// Claude Code blocks a prompt or a stop when a hook exits with 2, which curl does on a bad option; it never may here.
			const command = { type: 'command', command: `${curl.map((part) => `'${part}'`).join(' ')} --data-binary @- || true` };
			const hook = [{ hooks: [command] }];
			const bypass = !plan && toolMode === 'auto';
			// Before 2.1.335 Claude Code does not know the Interrupt hook, and stops at a warning about it before it starts.
			const interrupt = bot.task && compareVersions((await commandVersion('claude')) ?? '0.0.0', '2.1.335') >= 0;
			return {
				args: [
					...(resume ? ['--resume', resume] : []),
					...(modelId ? ['--model', modelId] : []),
					// Claude Code has no effort below low, as in the SDK run.
					...(effort ? ['--effort', effort === 'off' || effort === 'minimal' ? 'low' : effort] : []),
					...(plan ? ['--permission-mode', 'plan'] : bypass ? ['--permission-mode', 'bypassPermissions'] : []),
					'--append-system-prompt', bot.prompt,
					'--settings', JSON.stringify({
						autoMemoryDirectory: bot.notes,
						// The owner set this bot to auto, which is the consent Claude Code's bypass dialog asks for.
						...(bypass ? { skipDangerousModePermissionPrompt: true } : {}),
						hooks: { UserPromptSubmit: hook, Stop: hook, StopFailure: hook, ...(interrupt ? { Interrupt: hook } : {}), Notification: [{ matcher: 'permission_prompt', hooks: [command] }] },
					}),
					...task,
				],
				dispose,
				open: bot.open,
				launch,
			};
		} catch (error) {
			dispose();
			throw error;
		}
	};
}
