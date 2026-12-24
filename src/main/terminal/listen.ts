import { hookDigest } from '../tasks/tasks_hook_digest';
import { hooks, runners, type HookAnswer } from '../tasks/tasks_hook_state';
import type { BotTerminal, TerminalLaunch } from './bot';
import { followCodex } from './codex';
import { unhanded } from './handed';
import { marked } from './marked';
import { phrase } from '../phrase';

const OUTPUT = 2_000;

// Hears what a bot chat's program does, through the server Tasks uses for its webhooks, under the launch's id and token (see
// bot.ts): the turns that start, end or are stopped, the commands that end, when it waits for a permission and what it asks the
// app's tools; Codex's session file tells what its notify program does not. known: the notes the program has seen so far. A program
// the agents daemon kept running through a restart of the app is heard again the same way, with what it was launched with.
export function listenTurns(
	launch: TerminalLaunch,
	bot: Pick<BotTerminal, 'memory' | 'tools' | 'working' | 'rested' | 'ran' | 'asking' | 'ended' | 'since'>,
	known: string | undefined
): void {
	const { program, home } = launch;
	const mark = `kucedr-chat-${launch.session}`;
	const first = launch.task;
	// The message given on the command line is the first turn's, which the program may not report. Those of the app are kept
	// without the blank some are given behind.
	let asked = unhanded(launch.task ?? '');
	let startedAt = launch.startedAt ?? Date.now();
	// Claude Code stopped while a subagent or workflow of its works; the wake-up when it is done goes on with the same
	// turn. Shells and monitors are not waited for, since a server or a watch may never end.
	let waiting = false;
	// Claude Code started with a message would ask its model before it has the app's tools, so the hook that runs ahead of that
	// waits until it has their list, and a moment for it to take that in.
	let listed: (() => void) | undefined;
	const offered = program === 'claude' && launch.task ? new Promise<void>((resolve) => (listed = resolve)) : undefined;
	// The commands Claude Code runs in the background, by the id it tells their end with.
	const behind = new Map<string, string>();
	// Codex also tells the end of its side threads' turns, such as the one that writes the session's title; the chat's
	// own thread is the one saved with its mark.
	let thread = program === 'codex' ? launch.resume : undefined;
	// The turn of Codex's last message, and the last one it ended, which its notify program and its session file both tell.
	let turn: string | undefined;
	let last: string | undefined;
	let follow: ((anew?: boolean) => void) | undefined;
	const since = Date.now();
	const ran = (command: unknown, exitCode: unknown, output: unknown): void => {
		if (typeof command !== 'string' || !command) return;
		bot.ran({
			command,
			...(typeof exitCode === 'number' ? { exitCode } : {}),
			...(typeof output === 'string' && output.trim() ? { output: output.trim().slice(-OUTPUT) } : {}),
		});
	};
	const ended = (question: string, reply: string, error: unknown, at: number, own: unknown, transcript?: unknown, left?: boolean): void => {
		bot.ended({
			asked: question,
			reply,
			startedAt,
			endedAt: at,
			...(typeof own === 'string' && own ? { resume: own } : {}),
			...(typeof transcript === 'string' && transcript ? { transcript } : {}),
			...(typeof error === 'string' && error ? { error } : {}),
			...(left ? { behind: true } : {}),
		});
		startedAt = at;
	};
	// A turn with no reply is taken as failed, also when Codex says no error.
	const codexEnded = (id: string | undefined, question: string, reply: string, at: number, own: unknown, error?: string): void => {
		if (id && id === last) return;
		last = id;
		ended(question, reply, error || (reply ? undefined : phrase('codexNoReply')), at, own);
	};
	hooks.set(launch.id, hookDigest(launch.token));
	runners.set(launch.id, (body, at = Date.now()) => {
		let event: Record<string, unknown>;
		try {
			event = JSON.parse(body) as Record<string, unknown>;
		} catch {
			return 400;
		}
		if (event.jsonrpc) {
			if (event.method === 'tools/list' && listed) setTimeout(listed, 300);
			return bot.tools.answer(event);
		}
		const name = event.hook_event_name;
		if (name === 'UserPromptSubmit') {
			const prompt = String(event.prompt ?? '');
			// What Claude Code tells itself, such as that a subagent is done or a time it had set has come, is no new question.
			const itself = (event.source !== undefined && event.source !== 'user') || prompt.startsWith('<task-notification>');
			if (itself)
				for (const [, id, rest] of prompt.matchAll(/<task-id>([^<]+)<\/task-id>([\s\S]*?)<\/task-notification>/g)) {
					const code = /exit code (\d+)\)?\s*<\/summary>/.exec(rest)?.[1];
					ran(behind.get(id), code && Number(code), undefined);
					behind.delete(id);
				}
			if (!waiting) {
				if (!itself) asked = unhanded(prompt);
				startedAt = at;
			}
			bot.working(asked, startedAt, false, !itself ? at : waiting ? undefined : 0, typeof event.session_id === 'string' ? event.session_id : undefined);
			if (listed) setTimeout(listed, 3_000);
			// What was written while the app was closed has been answered since, without the notes.
			if (at < since) return 202;
			return Promise.resolve(offered).then(bot.memory).then(
				(now): HookAnswer => {
					if (now === known) return 202;
					known = now;
					const context = now ? `Your memory changed since you were last given it, from this session or another. It is now:\n${now}` : 'Your memory is empty.';
					return { status: 200, json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } } };
				},
				() => 202
			);
		}
		// Claude Code's own hooks after its shell tool: a command that fails says its exit code in the first line of the error, and one
		// that was not run has none; one that worked says no code, nor one that ran out of time or whose code Claude Code reads its own
		// way, such as grep's 1. One it moved to the background ends later.
		if (name === 'PostToolUse' || name === 'PostToolUseFailure') {
			const { command } = (event.tool_input ?? {}) as { command?: unknown };
			const { stdout, stderr, backgroundTaskId, timedOutAfterMs, returnCodeInterpretation } = (event.tool_response ?? {}) as Record<string, unknown>;
			const failed = /^Exit code (\d+)\s*([\s\S]*)$/.exec(String(event.error ?? ''));
			if (typeof backgroundTaskId === 'string' && backgroundTaskId) behind.set(backgroundTaskId, String(command ?? ''));
			else if (name === 'PostToolUse') ran(command, timedOutAfterMs || returnCodeInterpretation ? undefined : 0, [stdout, stderr].filter((part) => typeof part === 'string' && part).join('\n'));
			else if (failed) ran(command, Number(failed[1]), failed[2]);
			return 202;
		}
		// A command that ended in Pi, OpenCode or Cline, as the app's own code in them tells it.
		if (name === 'Command') {
			ran(event.command, event.exit_code, event.output);
			return 202;
		}
		if (name === 'Interrupt') {
			waiting = false;
			bot.rested();
			return 202;
		}
		// Claude Code's Notification hook runs only where it waits for the user; OpenCode tells too when it waits no more.
		if (name === 'Notification' || name === 'Answered') {
			bot.asking(name === 'Answered' ? '' : String(event.message ?? ''));
			return 202;
		}
		if (event.type === 'agent-turn-complete') {
			// Codex sends every message of the thread; the turn's own is the last.
			const input = Array.isArray(event['input-messages']) ? String(event['input-messages'].at(-1) ?? '') : undefined;
			// A session the user starts in Codex has the chat's mark too, and is the chat's from then on.
			// ponytail: heard of once its first turn ends, so a message the app types there before that is not seen to be taken.
			const found = event['thread-id'] === thread ? undefined : marked(mark, home, launch.resume ? undefined : launch.startedAt)?.thread;
			if (found && found !== thread) {
				const changed = thread !== undefined;
				thread = found;
				if (changed) follow?.(true);
			}
			// Without its saved session, the thread of work handed to the bot is the one that took the task.
			if (!thread && first) {
				if (input !== first) return 202;
				thread = typeof event['thread-id'] === 'string' ? event['thread-id'] : undefined;
			}
			if (thread && event['thread-id'] !== thread) return 202;
			// What the session file says of the turn comes before its end.
			follow?.();
			codexEnded(event['turn-id'] as string | undefined, input === undefined ? asked : unhanded(input), String(event['last-assistant-message'] ?? ''), at, event['thread-id']);
			return 202;
		}
		const failed = name === 'StopFailure';
		if (!failed && name !== 'Stop') return 202;
		const [running, set] = [event.background_tasks, event.session_crons].map((items): unknown[] => (Array.isArray(items) ? items : []));
		waiting = running.some((item) => ['subagent', 'workflow'].includes((item as { type?: unknown } | null)?.type as string));
		if (waiting) {
			bot.working(asked, startedAt, true);
			return 202;
		}
		// Claude Code's StopFailure names the kind of error, such as rate_limit, and at times what the API said, else the
		// error message it shows in place of a reply; Pi's Stop says its error as it is.
		const error = failed
			? [event.error, event.error_details || event.last_assistant_message].filter((part) => typeof part === 'string' && part).join(': ') || 'unknown'
			: event.error;
		ended(asked, failed ? '' : String(event.last_assistant_message ?? ''), error, at, event.session_id, event.transcript_path, running.length + set.length > 0);
		return 202;
	});
	if (program !== 'codex') return;
	void Promise.resolve(bot.since ?? since).then((from) => {
		follow = followCodex(
			() => {
				const found = marked(mark, home, launch.resume ? undefined : launch.startedAt);
				thread ??= found?.thread;
				return found?.file;
			},
			() => runners.has(launch.id),
			from,
			({ type, turn_id: id, last_agent_message: reply, error, item }, at) => {
				if (type === 'task_started') startedAt = at;
				else if (type === 'turn_aborted') bot.rested();
				// One with no message of the user's, such as a compaction, is no turn of the chat.
				else if (type === 'task_complete' && id && (turn ? id === turn : first)) codexEnded(id, asked, reply ?? '', at, thread, error?.message);
				else if (item?.type === 'UserMessage') {
					turn = id;
					asked = unhanded(item.content?.map((part) => part.text ?? '').join('\n') ?? '');
					bot.working(asked, startedAt, false, at, thread);
				} else if (item?.type === 'CommandExecution' && item.status !== 'declined' && at >= since) {
					// As with the other programs, one that ended while the app was closed is no news.
					const [, flag, line] = item.command ?? [];
					ran(flag === '-lc' || flag === '-c' ? line : item.command?.join(' '), item.exit_code, item.aggregated_output);
				}
			}
		);
	});
}
