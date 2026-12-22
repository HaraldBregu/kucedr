import type { Bot } from '../../shared/bot';
import { getToolConfiguration } from '../agent/agent_store';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { botIds } from '../../shared/bot_ids';
import { workspaceBots } from './workspace';

const ABOUT = 500;

// The other bots of a bot's workspace, for its prompt: who each is, what it is for and, when the bot can send them work, how to ask.
export function botPeers(bot: Bot): string {
	const others = workspaceBots(bot.workspace ?? DEFAULT_WORKSPACE).filter((other) => other.id !== bot.id);
	if (!others.length) return '';
	// The list of tools switched off is a model's; one that runs on a coding agent has all of the app's bot tools.
	const sends =
		getToolConfiguration('chat', { kind: 'builtin', id: 'bot' }).permission !== 'deny' && (Boolean(bot.harness) || !botIds(bot.toolsOff).includes('bot_send'));
	return [
		'',
		'',
		'## Other bots',
		`These are the user's other bots in this workspace.${sends ? ' You may ask any of them, for something they know or to do part of the work, with bot_send, by name. The bot sees nothing of this chat, so the text must carry all it needs. It works in the background: go on with what you can or end your turn, and its reply, its failure or its question comes to you here as a message. bot_status shows what the bots are doing now and bot_show gives the whole of one. Ask each only for what it is for.' : ''}`,
		...others.map((other) => {
			const about = other.description.replace(/\s+/g, ' ').trim();
			return `- ${other.name}${other.detail ? ` (${other.detail})` : ''}${other.harness ? `, on the coding agent ${other.harness.id}${other.harness.terminal ? ' in a terminal' : ''}` : ''}: ${about.length > ABOUT ? `${about.slice(0, ABOUT)}…` : about || 'no description'}`;
		}),
		...(sends && others.some((other) => other.harness)
			? [
					"A bot on a coding agent works in the workspace's files with that agent's own tools: ask it to read, write, run or fix code. When its agent needs a permission in a task you handed it, you are told; that is always the user's to give, so put the request to them in your reply and pass their answer on with bot_answer. One in a terminal puts it to the user there itself.",
				]
			: []),
	].join('\n');
}
