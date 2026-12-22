import { hookDigest } from '../tasks/tasks_hook_digest';
import { hooks, runners, type HookAnswer } from '../tasks/tasks_hook_state';
import type { BotTerminal, TerminalLaunch } from './bot';
import { handed } from './handed';
import { marked } from './marked';

// Hears the turns a bot chat's program ends, and when it waits for a permission, through the server Tasks uses for its
// webhooks, under the launch's id and token (see bot.ts); known: the notes the program has seen so far. A program the agents
// daemon kept running through a restart of the app is heard again the same way, with what it was launched with.
export function listenTurns(launch: TerminalLaunch, bot: Pick<BotTerminal, 'memory' | 'asking' | 'ended'>, known: string | undefined): void {
	const { program, home } = launch;
	const mark = `kucedr-chat-${launch.session}`;
	const first = launch.task ? handed(launch.task) : undefined;
	// The task, given on the command line, is the first turn's message, which the program may not report, or reports
	// behind its first line.
	let asked = launch.task ?? '';
	const said = (text: string): string => (launch.task && text === first ? launch.task : text);
	let startedAt = launch.startedAt ?? Date.now();
	// Claude Code stopped while a subagent or workflow of its works; the wake-up when it is done goes on with the same
	// turn. Shells and monitors are not waited for, since a server or a watch may never end.
	let waiting = false;
	// Codex also tells the end of its side threads' turns, such as the one that writes the session's title; the chat's
	// own thread is the one saved with its mark.
	let thread = program === 'codex' ? launch.resume : undefined;
	// What happened while the app was closed was answered then, without the notes.
	const since = Date.now();
	hooks.set(launch.id, hookDigest(launch.token));
	runners.set(launch.id, (body, at = Date.now()) => {
		let event: Record<string, unknown>;
		try {
			event = JSON.parse(body) as Record<string, unknown>;
		} catch {
			return 400;
		}
		if (event.hook_event_name === 'UserPromptSubmit') {
			// What Claude Code tells itself, such as that a subagent is done, is no new question.
			if (!waiting && event.source !== 'system') {
				asked = said(String(event.prompt ?? ''));
				startedAt = at;
			}
			if (at < since) return 202;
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
		bot.ended({
			asked: question,
			reply,
			startedAt,
			endedAt: at,
			...(typeof own === 'string' && own ? { resume: own } : {}),
			...(typeof transcript === 'string' && transcript ? { transcript } : {}),
			...(typeof error === 'string' && error ? { error } : {}),
		});
		startedAt = at;
		return 202;
	});
}
