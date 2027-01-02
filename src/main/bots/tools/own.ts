import type { Bot } from '../../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import type { Tool } from '../../agent/types';
import type { CodingSessions } from '../../coding/background';
import { botToolOn } from '../allowed';
import { boardTools } from '../board/tools';
import { botTool } from './bot';
import { callerTool } from './caller';
import type { BotJobs } from './delegate';
import { notifyTool } from './notify';
import { setupTool } from './setup';
import { terminalTool } from './terminal';

// What a bot has of the app's bot tools, however it runs: the other bots (peers), terminals of its own, whoever handed it its task,
// and its own background tasks, these only with the user in the chat (windowed): what a bot reads while it works alone must not be able to
// reschedule it. chain: who waits on this chat, the bot itself last. notifies: the chat it tells the user from, none in another user's task;
// led: the bots whose work led to this run, the bot itself last, for the board, given with notifies while bots may hand each other work.
// user: false when the turn needs the user's word for what asks and has none, as a report in a chat from a chat app, where nothing asks.
export function ownTools(
	bot: Bot,
	{ jobs, chain, windowed, peers, terminals, coding, notifies, led, user = true }: { jobs: BotJobs; chain: readonly string[]; windowed: boolean; peers: boolean; terminals: boolean; coding?: CodingSessions; notifies?: string; led?: () => readonly string[]; user?: boolean }
): Tool[] {
	return [...(peers ? [botTool(jobs, chain, coding, user)] : []), ...(terminals ? [terminalTool(jobs)] : []), ...(chain.length > 1 ? [callerTool(jobs)] : []), ...(windowed ? [setupTool(bot.id)] : []), ...(notifies ? [notifyTool(bot, notifies)] : []), ...(notifies && led && botToolOn() ? boardTools(bot.id, bot.workspace ?? DEFAULT_WORKSPACE, led) : [])];
}
