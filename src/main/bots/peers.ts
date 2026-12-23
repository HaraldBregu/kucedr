import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { botTools } from '../../shared/bot_tools';
import { about } from './about';
import { botToolOn } from './allowed';
import { workspaceBots } from './workspace';

// The other bots of a bot's workspace, for its prompt: who each is, what it is for and, when the bot can send them work, how to ask.
export function botPeers(bot: Bot, callers: readonly string[] = []): string {
	const others = workspaceBots(bot.workspace ?? DEFAULT_WORKSPACE).filter((other) => other.id !== bot.id);
	if (!others.length) return '';
	// The list of tools is a model's; one that runs on a coding agent has all of the app's bot tools.
	const has = (id: string): boolean => Boolean(bot.harness) || botTools(bot).includes(id);
	const sends = botToolOn() && has('bot_send') && callers.length < 2;
	return [
		'',
		'',
		'## Other bots',
		`These are the user's other bots in this workspace.${sends ? ` You may ask any of them, for something they know or to do part of the work, with bot_send, by name. The bot sees nothing of this chat, so the text must carry all it needs. It works in the background: go on with what you can or end your turn, and its reply, its failure or its question comes to you here as a message.${has('bot_status') ? ' bot_status shows what the bots are doing now.' : ''}${has('bot_show') ? ' bot_show gives the whole of one.' : ''} Ask each only for what it is for, and send nothing that needs neither work nor an answer, such as thanks: each message starts the bot.` : ''}`,
		...others.map(
			(other) =>
				`- ${about(other, 500)}${callers.at(-1) === other.id ? ' It handed you this task: ask it with the caller tool.' : callers.includes(other.id) ? ' It waits for this task, so you cannot ask it.' : ''}`
		),
		...(sends && has('bot_answer') && others.some((other) => other.harness)
			? [
					"A bot on a coding agent works in the workspace's files with that agent's own tools: ask it to read, write, run or fix code. When its agent needs a permission in a task you handed it, you are told; that is always the user's to give. Put the request to them in your reply, or in a task you were handed yourself to whoever handed it to you with the caller tool, and pass their answer on with bot_answer. One in a terminal puts it to the user there itself.",
				]
			: []),
	].join('\n');
}
