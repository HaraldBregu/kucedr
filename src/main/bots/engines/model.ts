import { SOUL_FILE, USER_FILE } from '../../agent/system';
import type { RunParts } from '../../agent/runner/parts';
import type { CodingSessions } from '../../coding/background';
import type { Bot } from '../../../shared/bot';
import { botIds } from '../../../shared/bot_ids';
import { botNow } from '../now';
import { buildBotPrompt } from '../prompt';
import { botTool } from '../tools/bot';
import { callerTool } from '../tools/caller';
import type { BotJobs } from '../tools/delegate';
import { setupTool } from '../tools/setup';
import { botToolset } from '../tools/tools';

// What a bot that answers through a model brings to the run loop. role: who it is and what kind of session this is; chain: who
// waits on this chat, the bot itself last; windowed: the user is in the chat; remote: the task is another user's.
export function modelParts(
	bot: Bot,
	{
		session,
		role,
		jobs,
		chain,
		windowed,
		remote,
		coding,
	}: { session: string; role: string; jobs: BotJobs; chain: readonly string[]; windowed: boolean; remote: boolean; coding?: CodingSessions }
): RunParts {
	const askFirst = botIds(bot.toolsAsk);
	return {
		own: (on) => [
			...(on('bot') && !remote ? [botTool(jobs, chain, coding)] : []),
			...(chain.length > 1 ? [callerTool(jobs)] : []),
			// Only with the user in the chat: what a bot reads while it works alone must not be able to reschedule it.
			...(windowed ? [setupTool(bot.id)] : []),
		],
		// Another user's task runs no commands: the sandbox reads files outside the workspace, where its file tools are refused.
		...(remote ? { without: ['bash', 'process'] } : {}),
		...(bot.skills ? { skills: bot.skills } : {}),
		mcp: bot.mcp ?? [],
		// A bot has one tool per function of each main tool, split from the tools built for this run.
		shape: botToolset,
		shared: (tool) => !(askFirst.includes(tool.id) && (remote || windowed)),
		unattended: !remote,
		profile: [SOUL_FILE, USER_FILE],
		prompt: (tools, listed, profile) => buildBotPrompt(role, tools, listed, profile),
		note: () => (remote ? '' : botNow(bot.id, session)),
		security: { ...(remote ? {} : { fullAccess: true }), askFirst },
	};
}
