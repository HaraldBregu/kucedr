import type { Bot } from '../../../shared/bot';
import type { Tool } from '../../agent/types';
import type { CodingSessions } from '../../coding/background';
import { botTool } from './bot';
import { callerTool } from './caller';
import type { BotJobs } from './delegate';
import { setupTool } from './setup';
import { terminalTool } from './terminal';

// What a bot has of the app's bot tools, however it runs: the other bots (peers), terminals of its own, whoever handed it its task,
// and its own background tasks, these only with the user in the chat (windowed): what a bot reads while it works alone must not be able to
// reschedule it. chain: who waits on this chat, the bot itself last.
export function ownTools(
	bot: Bot,
	{ jobs, chain, windowed, peers, terminals, coding }: { jobs: BotJobs; chain: readonly string[]; windowed: boolean; peers: boolean; terminals: boolean; coding?: CodingSessions }
): Tool[] {
	return [...(peers ? [botTool(jobs, chain, coding)] : []), ...(terminals ? [terminalTool(jobs)] : []), ...(chain.length > 1 ? [callerTool(jobs)] : []), ...(windowed ? [setupTool(bot.id)] : [])];
}
