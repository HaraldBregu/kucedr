import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { withinWorkspace } from '../workspaces/within';
import type { BotTerminalOf, TerminalLaunch } from './bot';
import { endLaunch } from './end';
import { listenTurns } from './listen';

// What ends a bot chat's program taken on again; see botAdopt.
export type BotAdopt = (launch: TerminalLaunch) => Promise<((code?: number) => void) | undefined>;

// A bot chat's program the agents daemon kept running through a restart of the app: the chat is set up again as the bot's,
// in its workspace, and its turns are heard again under the id and token it was launched with.
// ponytail: a turn it ended while the app was closed is lost, its curl had nowhere to go; the terminal still shows it.
export function botAdopt(terminal: BotTerminalOf): BotAdopt {
	return async (launch) => {
		const bot = await withinWorkspace(launch.workspace, () => terminal(launch.session, launch.program));
		if (!bot) return undefined;
		await serveHooks(hookRun);
		listenTurns(launch, bot, await bot.memory());
		return endLaunch(launch.id, bot.closed);
	};
}
