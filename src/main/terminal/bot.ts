import { randomBytes, randomUUID } from 'node:crypto';
import type { Bot } from '../../shared/bot';
import type { TerminalProgram } from '../../shared/terminal';
import { hookDigest } from '../tasks/tasks_hook_digest';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { hits, hooks, runners, type HookAnswer } from '../tasks/tasks_hook_state';
import { marked } from './marked';
import { saved } from './saved';

// env: added to the program's environment.
export type BotLaunch = (
	program: TerminalProgram,
	session: string
) => Promise<{ readonly args: string[]; readonly env?: Record<string, string>; readonly dispose: () => void } | undefined>;

// A turn the program ended; resume is the id of its own session, which it is started with again when the chat opens,
// transcript the file the program keeps that session in, when it says.
export interface TerminalTurn {
	readonly asked: string;
	readonly reply: string;
	readonly startedAt: number;
	readonly resume?: string;
	readonly transcript?: string;
}

// A bot's terminal chat as the agent sets it up.
// prompt: who the bot is and what kind of session this is, for the program's system prompt.
// task: the first message the program starts with and sends at once, when the chat was opened for work handed to the bot.
// notes: the folder of notes every session of the bot shares, whatever program runs it; memory() is their text as it is now.
// ended: a turn the program ended; closed: the program is gone, whether it ended or was ended.
export interface BotTerminal {
	readonly prompt: string;
	readonly task?: string;
	readonly resume?: string;
	readonly harness?: Bot['harness'];
	readonly notes: string;
	readonly memory: () => Promise<string>;
	readonly ended: (turn: TerminalTurn) => Promise<void>;
	readonly closed: () => void;
}

type BotTerminalOf = (session: string, program: TerminalProgram) => Promise<BotTerminal | undefined>;

// What the agent asks of the terminals, set at startup: start a bot chat's program in main, with no window, inside the bot's
// workspace scope; end it; and whether a window shows it.
export interface BotTerminals {
	open(session: string, program: TerminalProgram, cwd: string): Promise<void>;
	close(session: string): void;
	watched(session: string): boolean;
}

// A bot's terminal chat: its agent's program starts with the bot's prompt and memory, resumes the chat's own session of that
// agent, and tells the app each turn it ends through the server Tasks uses for its webhooks, with curl: Claude Code from its
// UserPromptSubmit and Stop hooks, Codex from its notify program. Every chat of the bot shares its memory: each starts with it,
// and Claude Code also gets it again before a message when another chat has changed it.
// ponytail: Claude Code and Codex only; Pi needs an extension and Cline a hooks folder for the same. Codex runs a project's
// hooks only once they are trusted, so its chats get the memory when they start or resume.
export function botLaunch(terminal: BotTerminalOf): BotLaunch {
	return async (program, session) => {
		if (program !== 'claude' && program !== 'codex') return undefined;
		const bot = await terminal(session, program);
		if (!bot) return undefined;
		const mark = `kucedr-chat-${session}`;
		const resume = bot.resume && (program === 'codex' ? marked(mark) : saved(bot.resume) ? bot.resume : undefined);
		let known = await bot.memory();
		const id = `terminal-${randomUUID()}`;
		const token = randomBytes(24).toString('hex');
		let asked = '';
		let startedAt = Date.now();
		hooks.set(id, hookDigest(token));
		runners.set(id, (body) => {
			let event: Record<string, unknown>;
			try {
				event = JSON.parse(body) as Record<string, unknown>;
			} catch {
				return 400;
			}
			if (event.hook_event_name === 'UserPromptSubmit') {
				asked = String(event.prompt ?? '');
				startedAt = Date.now();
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
			const codex = event.type === 'agent-turn-complete';
			if (!codex && event.hook_event_name !== 'Stop') return 202;
			const reply = String((codex ? event['last-assistant-message'] : event.last_assistant_message) ?? '');
			// Codex sends every message of the thread; the turn's own is the last.
			const question = codex && Array.isArray(event['input-messages']) ? String(event['input-messages'].at(-1) ?? '') : asked;
			const own = codex ? event['thread-id'] : event.session_id;
			void bot.ended({ asked: question, reply, startedAt, ...(typeof own === 'string' && own ? { resume: own } : {}) });
			startedAt = Date.now();
			return 202;
		});
		const dispose = (): void => {
			hooks.delete(id);
			runners.delete(id);
			hits.delete(id);
		};
		try {
			const port = await serveHooks(hookRun);
			const { modelId, effort, toolMode, plan } = bot.harness ?? {};
			const curl = ['curl', '-s', '-m', '5', '-H', `Authorization: Bearer ${token}`, '-H', 'Content-Type: application/json', '-X', 'POST', `http://127.0.0.1:${port}/hook/${id}`];
			if (program === 'codex')
				return {
					args: [
						...(resume ? ['resume', resume] : []),
						...(modelId ? ['-m', modelId] : []),
						...(effort ? ['-c', `model_reasoning_effort=${JSON.stringify(effort === 'off' ? 'none' : effort)}`] : []),
						...(toolMode === 'auto' ? ['-a', 'never', '-s', 'workspace-write'] : []),
						'-c', `developer_instructions=${JSON.stringify(`${bot.prompt}\n\n(${mark})`)}`, '-c', `notify=${JSON.stringify([...curl, '-d'])}`,
					],
					dispose,
				};
			const hook = [{ hooks: [{ type: 'command', command: `${curl.map((part) => `'${part}'`).join(' ')} --data-binary @-` }] }];
			return {
				args: [
					...(resume ? ['--resume', resume] : []),
					...(modelId ? ['--model', modelId] : []),
					// Claude Code has no effort below low, as in the SDK run.
					...(effort ? ['--effort', effort === 'off' || effort === 'minimal' ? 'low' : effort] : []),
					...(plan ? ['--permission-mode', 'plan'] : toolMode === 'auto' ? ['--permission-mode', 'bypassPermissions'] : []),
					'--append-system-prompt', bot.prompt, '--settings', JSON.stringify({ hooks: { UserPromptSubmit: hook, Stop: hook } }),
				],
				dispose,
			};
		} catch (error) {
			dispose();
			throw error;
		}
	};
}
