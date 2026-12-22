import { rmSync } from 'node:fs';
import { clineAnswer } from './answer';
import type { BotTerminal, TerminalLaunch } from './bot';
import { launchFile } from './launch';
import { hits, hooks, runners } from '../tasks/tasks_hook_state';

// What ends a bot chat's launch once its program is gone: its hooks, the files with its token and its prompt, then the chat's
// terminal with the program's exit code. Cline tells no turn, so what it answered to a task is told as one first.
export function endLaunch(
	{ id, program, task, home, startedAt = 0 }: Pick<TerminalLaunch, 'id' | 'program' | 'task' | 'home' | 'startedAt'>,
	bot: Pick<BotTerminal, 'ended' | 'closed'>
): (code?: number) => void {
	return (code) => {
		hooks.delete(id);
		runners.delete(id);
		hits.delete(id);
		rmSync(launchFile(id, 'header'), { force: true });
		rmSync(launchFile(id, 'md'), { force: true });
		const reply = program === 'cline' && task && home && code === 0 ? clineAnswer(task, home, startedAt) : undefined;
		if (task && reply) bot.ended({ asked: task, reply, startedAt, endedAt: Date.now() });
		bot.closed(code);
	};
}
