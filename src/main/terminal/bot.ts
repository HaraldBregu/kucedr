import { randomBytes, randomUUID } from 'node:crypto';
import type { TerminalProgram } from '../../shared/terminal';
import { hookDigest } from '../tasks/tasks_hook_digest';
import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { hits, hooks, runners } from '../tasks/tasks_hook_state';
import { saved } from './saved';

export type BotLaunch = (program: TerminalProgram, session: string) => Promise<{ readonly args: string[]; readonly dispose: () => void } | undefined>;

// A turn the program ended; resume is the id of its own session, which it is started with again when the chat opens.
export interface TerminalTurn {
	readonly asked: string;
	readonly reply: string;
	readonly startedAt: number;
	readonly resume?: string;
}

type BotTerminal = (session: string) => Promise<{ prompt: string; resume?: string; ended: (turn: TerminalTurn) => Promise<void> } | undefined>;

// A bot's terminal chat: its agent's program starts with the bot's prompt and memory, and tells the app each turn it ends
// through the server Tasks uses for its webhooks, with curl: Claude Code from its UserPromptSubmit and Stop hooks, Codex from its notify program.
// ponytail: Claude Code and Codex only; Pi needs an extension and Cline a hooks folder for the same.
export function botLaunch(terminal: BotTerminal): BotLaunch {
	return async (program, session) => {
		if (program !== 'claude' && program !== 'codex') return undefined;
		const bot = await terminal(session);
		if (!bot) return undefined;
		const resume = bot.resume && saved(program, bot.resume) ? bot.resume : undefined;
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
				return 202;
			}
			const codex = event.type === 'agent-turn-complete';
			if (!codex && event.hook_event_name !== 'Stop') return 202;
			const reply = String((codex ? event['last-assistant-message'] : event.last_assistant_message) ?? '');
			const question = codex && Array.isArray(event['input-messages']) ? event['input-messages'].map(String).join('\n') : asked;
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
			const curl = ['curl', '-s', '-m', '5', '-H', `Authorization: Bearer ${token}`, '-H', 'Content-Type: application/json', '-X', 'POST', `http://127.0.0.1:${port}/hook/${id}`];
			if (program === 'codex')
				return {
					args: [...(resume ? ['resume', resume] : []), '-c', `developer_instructions=${JSON.stringify(bot.prompt)}`, '-c', `notify=${JSON.stringify([...curl, '-d'])}`],
					dispose,
				};
			const hook = [{ hooks: [{ type: 'command', command: `${curl.map((part) => `'${part}'`).join(' ')} --data-binary @-` }] }];
			return {
				args: [...(resume ? ['--resume', resume] : []), '--append-system-prompt', bot.prompt, '--settings', JSON.stringify({ hooks: { UserPromptSubmit: hook, Stop: hook } })],
				dispose,
			};
		} catch (error) {
			dispose();
			throw error;
		}
	};
}
