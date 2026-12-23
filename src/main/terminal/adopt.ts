import { hookRun } from '../tasks/tasks_hook_run';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { withinWorkspace } from '../workspaces/within';
import type { BotTerminalOf, TerminalLaunch } from './bot';
import { endLaunch } from './end';
import { listenTurns } from './listen';

// What ends a bot chat's program taken on again; see botAdopt.
export type BotAdopt = (launch: TerminalLaunch, port?: number) => Promise<((code?: number, last?: string) => void) | undefined>;

// A bot chat's program the agents daemon kept running through a restart of the app: the chat is set up again as the bot's,
// in its workspace, and its turns are heard and its calls of the app's tools answered again under the id and token it was launched
// with. port: where its daemon takes its hooks; the programs of an earlier version's daemon post theirs to the app, so what they
// ended while it was closed is lost.
export function botAdopt(terminal: BotTerminalOf): BotAdopt {
	return async (launch) => {
		const bot = await withinWorkspace(launch.workspace, () => terminal(launch.session, launch.program, launch.settings));
		if (!bot) return undefined;
		await serveHooks(hookRun);
		// Its notes may have changed while the app was closed, so its next message gets them anew.
		listenTurns(launch, bot, undefined);
		return endLaunch(launch.id, bot.closed);
	};
}
