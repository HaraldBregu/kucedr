import { SOUL_FILE, USER_FILE } from '../../agent/system';
import type { RunParts } from '../../agent/runner/parts';
import { named } from '../../agent/tools/mcp/named';
import type { CodingSessions } from '../../coding/background';
import type { Bot } from '../../../shared/bot';
import { botIds } from '../../../shared/bot_ids';
import { botNow } from '../now';
import { buildBotPrompt } from '../prompt';
import type { BotJobs } from '../tools/delegate';
import { ownTools } from '../tools/own';
import { botToolset } from '../tools/tools';

// What a bot that answers through a model brings to the run loop. role: who it is and what kind of session this is; chain: who
// waits on this chat, the bot itself last; windowed: the user is in the chat; talks: it is one with the user, who can answer there also when
// it goes on by itself; phone: the user writes from a chat app, where nobody can approve a call, so every call runs; user: false in such a
// chat when no message of the user started the turn; remote: the task is another user's; led: the bots whose work led to this run, the
// bot itself last.
export function modelParts(
	bot: Bot,
	{
		session,
		role,
		jobs,
		chain,
		windowed,
		talks,
		phone,
		user,
		remote,
		coding,
		led,
	}: { session: string; role: string; jobs: BotJobs; chain: readonly string[]; windowed: boolean; talks: boolean; phone: boolean; user: boolean; remote: boolean; coding?: CodingSessions; led: () => readonly string[] }
): RunParts {
	const askFirst = botIds(bot.toolsAsk);
	return {
		own: (on) => ownTools(bot, { jobs, chain, windowed, peers: on('bot') && !remote, terminals: !remote, coding, user, ...(remote ? {} : { notifies: session, led }) }),
		// Another user's task runs no commands: the sandbox reads files outside the workspace, where its file tools are refused. It changes
		// no files either, since coding agents follow some of them as instructions, and writes to no chat app.
		...(remote ? { without: ['bash', 'process', 'write', 'edit', 'patch', 'channels'] } : {}),
		...(bot.skills ? { skills: bot.skills } : {}),
		mcp: bot.mcp ?? [],
		// A bot has one tool per function of each main tool, split from the tools built for this run.
		shape: botToolset,
		shared: (tool) => !(named(askFirst, tool) && (remote || talks)),
		unattended: !remote,
		profile: remote ? [SOUL_FILE] : [SOUL_FILE, USER_FILE],
		prompt: (tools, listed, profile) => buildBotPrompt(role, tools, listed, profile),
		note: () => (remote ? '' : botNow(bot.id, session)),
		security: { ...(remote ? {} : { fullAccess: true }), askFirst, ...(phone ? { granted: true } : talks ? { answerable: true } : {}) },
	};
}
