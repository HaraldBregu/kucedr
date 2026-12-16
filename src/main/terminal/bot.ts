import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Bot } from '../../shared/bot';
import type { TerminalProgram } from '../../shared/terminal';
import { hookDigest } from '../tasks/tasks_hook_digest';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { userDataLocation } from '../shared/user_data_location';
import { hits, hooks, runners, type HookAnswer } from '../tasks/tasks_hook_state';
import { kept } from './kept';
import { marked } from './marked';
import { opencodePlugin } from './opencode';
import { piExtension } from './pi';
import { saved } from './saved';

// environment: the one the program runs with; env: added to it. dispose takes the program's exit code when it exited by
// itself, -1 when a signal ended it.
export type BotLaunch = (
	program: TerminalProgram,
	session: string,
	environment: Readonly<Record<string, string | undefined>>
) => Promise<{ readonly args: string[]; readonly env?: Record<string, string>; readonly dispose: (code?: number) => void } | undefined>;

// A turn the program ended; resume is the id of its own session, which it is started with again when the chat opens,
// transcript the file the program keeps that session in, when it says; error: the turn ended on an error, such as a usage
// limit, in place of a reply.
export interface TerminalTurn {
	readonly asked: string;
	readonly reply: string;
	readonly startedAt: number;
	readonly resume?: string;
	readonly transcript?: string;
	readonly error?: string;
}

// A bot's terminal chat as the agent sets it up.
// prompt: who the bot is and what kind of session this is, for the program's system prompt.
// task: the first message the program starts with and sends at once, when the chat was opened for work handed to the bot.
// notes: the folder of notes every session of the bot shares, whatever program runs it; memory() is their text as it is now.
// ended: a turn the program ended; asking: the program waits for a person, such as on a permission it asks for, with what
// it says; closed: the program is gone, whether it ended or was ended, with its exit code when it exited by itself.
export interface BotTerminal {
	readonly prompt: string;
	readonly task?: string;
	readonly resume?: string;
	readonly harness?: Bot['harness'];
	readonly notes: string;
	readonly memory: () => Promise<string>;
	readonly ended: (turn: TerminalTurn) => Promise<void>;
	readonly asking: (text: string) => void;
	readonly closed: (code?: number) => void;
}

type BotTerminalOf = (session: string, program: TerminalProgram) => Promise<BotTerminal | undefined>;

// What the agent asks of the terminals, set at startup: start a bot chat's program in main, with no window, inside the bot's
// workspace scope; end it; and whether a window shows it.
export interface BotTerminals {
	open(session: string, program: TerminalProgram, cwd: string): Promise<void>;
	close(session: string): void;
	watched(session: string): boolean;
}

// A bot's terminal chat: its agent's own program starts as the bot, with the bot's prompt and, on the bot's default program,
// its model, effort and permissions; when the chat was opened for work handed to the bot, with that task as its first
// message, behind a fixed first line, sent at once. Every session of the bot shares its notes folder, whatever program runs
// it: Claude Code keeps its auto memory there, the others are told in their prompt to keep MEMORY.md. Claude Code, Codex, Pi
// and OpenCode tell the app each turn they end, or end on an error, through the server Tasks uses for its webhooks, with a
// token of the launch's own: Claude Code from its UserPromptSubmit, Stop and StopFailure hooks and Codex from its notify
// program, with curl reading the token from a file only the user can read, Pi from an extension (see pi.ts) and OpenCode
// from a plugin (see opencode.ts) with it in their environment. A Stop of Claude Code's while a subagent or workflow of its
// works ends no turn: the Stop after that work wakes it does. Claude Code, Pi and OpenCode also tell when they wait for a
// permission: Claude Code from its Notification hook. Claude Code, Pi and OpenCode also get the notes again before a message
// when another session has changed them, and a resumed Claude Code session before its first. Claude Code, Codex and
// OpenCode resume the chat's own session of their agent; Pi keeps one session per chat, under the chat's id.
// ponytail: Codex runs a project's hooks only once they are trusted, so its chats get the notes when they start or resume.
// ponytail: the prompt, with the bot's memory and notes in it, is still on the command line, where other processes can read it.
// ponytail: Cline reports no turns, since its hooks cannot be set per launch in 3.0.76 (it reads its --hooks-dir nowhere): work
// handed to a bot on Cline runs once, without Cline's TUI, and ends when its program exits; each of its chats starts anew.
export function botLaunch(terminal: BotTerminalOf): BotLaunch {
	return async (program, session, environment) => {
		const bot = await terminal(session, program);
		if (!bot) return undefined;
		const id = `terminal-${randomUUID()}`;
		// curl reads the token from a file only this user can read, so it is on no command line and in no environment.
		const header = path.join(userDataLocation(), 'terminal', `${id}.header`);
		const dispose = (code?: number): void => {
			hooks.delete(id);
			runners.delete(id);
			hits.delete(id);
			rmSync(header, { force: true });
			bot.closed(code);
		};
		try {
			const { modelId, effort, toolMode, plan } = bot.harness ?? {};
			// Behind a fixed first line, so no program reads the task as an option, a subcommand, a file to attach or a command.
			const first = bot.task ? `The task handed to you:\n${bot.task}` : undefined;
			const task = first ? [first] : [];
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
						'-s', bot.prompt,
						...task,
					],
					dispose,
				};
			}
			const mark = `kucedr-chat-${session}`;
			// Codex keeps its sessions under the CODEX_HOME it runs with, which can come from the user's shell.
			const home = environment.CODEX_HOME;
			const resume =
				bot.resume &&
				(program === 'codex'
					? marked(mark, home)
					: (program === 'claude' && saved(bot.resume)) || (program === 'opencode' && kept(bot.resume, environment))
						? bot.resume
						: undefined);
			// A resumed Claude Code session holds the notes as they were when it last ran, so its first message gets them anew.
			let known: string | undefined = program === 'claude' && resume ? undefined : await bot.memory();
			const token = randomBytes(24).toString('hex');
			// The task, given on the command line, is the first turn's message, which the program may not report, or reports
			// behind its first line.
			let asked = bot.task ?? '';
			const said = (text: string): string => (bot.task && text === first ? bot.task : text);
			let startedAt = Date.now();
			// Claude Code stopped while a subagent or workflow of its works; the wake-up when it is done goes on with the same
			// turn. Shells and monitors are not waited for, since a server or a watch may never end.
			let waiting = false;
			// Codex also tells the end of its side threads' turns, such as the one that writes the session's title; the chat's
			// own thread is the one saved with its mark.
			let thread = program === 'codex' ? resume : undefined;
			hooks.set(id, hookDigest(token));
			runners.set(id, (body) => {
				let event: Record<string, unknown>;
				try {
					event = JSON.parse(body) as Record<string, unknown>;
				} catch {
					return 400;
				}
				if (event.hook_event_name === 'UserPromptSubmit') {
					if (!waiting) {
						asked = said(String(event.prompt ?? ''));
						startedAt = Date.now();
					}
					return bot.memory().then(
						(now): HookAnswer => {
							if (now === known) return 202;
							known = now;
							const context = now ? `Your memory changed since this session started, from your other chats. It is now:\n${now}` : 'Your memory is now empty.';
							return { status: 200, json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } } };
						},
						() => 202
					);
				}
				// Claude Code's Notification hook runs only for its permission prompts.
				if (event.hook_event_name === 'Notification') {
					bot.asking(String(event.message ?? ''));
					return 202;
				}
				const codex = event.type === 'agent-turn-complete';
				const failed = event.hook_event_name === 'StopFailure';
				if (!codex && !failed && event.hook_event_name !== 'Stop') return 202;
				// Codex sends every message of the thread; the turn's own is the last.
				const input = codex && Array.isArray(event['input-messages']) ? String(event['input-messages'].at(-1) ?? '') : undefined;
				if (codex) {
					thread ??= marked(mark, home);
					// Without its saved session, the thread of work handed to the bot is the one that took the task.
					if (!thread && first) {
						if (input !== first) return 202;
						thread = typeof event['thread-id'] === 'string' ? event['thread-id'] : undefined;
					}
					if (thread && event['thread-id'] !== thread) return 202;
				}
				waiting = Array.isArray(event.background_tasks) && event.background_tasks.some((item) => ['subagent', 'workflow'].includes((item as { type?: unknown } | null)?.type as string));
				if (waiting) return 202;
				const reply = failed ? '' : String((codex ? event['last-assistant-message'] : event.last_assistant_message) ?? '');
				const question = input === undefined ? asked : said(input);
				const own = codex ? event['thread-id'] : event.session_id;
				// Codex's notify names no transcript.
				const transcript = codex ? undefined : event.transcript_path;
				// Claude Code's StopFailure names the kind of error, such as rate_limit, and at times what the API said, else the
				// error message it shows in place of a reply; Pi's Stop says its error as it is.
				// Codex's notify says no error; a turn with no reply is taken as one.
				const error = failed
					? [event.error, event.error_details || event.last_assistant_message].filter((part) => typeof part === 'string' && part).join(': ') || 'unknown'
					: codex && !reply
						? 'Codex ended the turn without a reply.'
						: event.error;
				void bot.ended({
					asked: question,
					reply,
					startedAt,
					...(typeof own === 'string' && own ? { resume: own } : {}),
					...(typeof transcript === 'string' && transcript ? { transcript } : {}),
					...(typeof error === 'string' && error ? { error } : {}),
				});
				startedAt = Date.now();
				return 202;
			});
			const port = await serveHooks(hookRun);
			const url = `http://127.0.0.1:${port}/hook/${id}`;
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
				};
			if (program === 'opencode') {
				// OpenCode reads the bot's prompt as instructions before every request, from a file only this user can read.
				const instructions = path.join(userDataLocation(), 'terminal', `${id}.md`);
				mkdirSync(path.dirname(instructions), { recursive: true });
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
							plugin: [pathToFileURL(opencodePlugin()).href],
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
					dispose: (code) => {
						rmSync(instructions, { force: true });
						dispose(code);
					},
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
				};
			// Claude Code blocks a prompt or a stop when a hook exits with 2, which curl does on a bad option; it never may here.
			const command = { type: 'command', command: `${curl.map((part) => `'${part}'`).join(' ')} --data-binary @- || true` };
			const hook = [{ hooks: [command] }];
			const bypass = !plan && toolMode === 'auto';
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
						hooks: { UserPromptSubmit: hook, Stop: hook, StopFailure: hook, Notification: [{ matcher: 'permission_prompt', hooks: [command] }] },
					}),
					...task,
				],
				dispose,
			};
		} catch (error) {
			dispose();
			throw error;
		}
	};
}
