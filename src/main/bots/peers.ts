import type { Bot } from '../../shared/bot';
import { getToolConfiguration } from '../agent/agent_store';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { workspaceBots } from './workspace';

// The other bots of a bot's workspace, for its prompt: who each is, what it is for and how to ask it; empty when its bot tool is off.
// A bot on a coding agent is not given this: it has no tool to ask with.
export function botPeers(bot: Bot): string {
	if (bot.toolsOff.includes('bot') || getToolConfiguration('chat', { kind: 'builtin', id: 'bot' }).permission === 'deny') return '';
	const others = workspaceBots(bot.workspace ?? DEFAULT_WORKSPACE).filter((other) => other.id !== bot.id);
	if (!others.length) return '';
	return `\n\n## Other bots\nThese are the user's other bots in this workspace. You may ask any of them, for something they know or to do part of the work, with the bot tool, action send, by name. The bot sees nothing of this chat, so the text must carry all it needs; you are told here when it has finished, failed or has a question. Ask each only for what it is for.\n${others
		.map(
			(other) =>
				`- ${other.name}${other.detail ? ` (${other.detail})` : ''}${other.harness ? `, on the coding agent ${other.harness.id}` : ''}: ${other.description.replace(/\s+/g, ' ').slice(0, 300) || 'no description'}`
		)
		.join('\n')}${
		others.some((other) => other.harness)
			? "\nA bot on a coding agent works in the workspace's files with that agent's own tools: ask it to read, write, run or fix code. When its agent needs a permission in a task you handed it, you are told; that is always the user's to give, so put the request to them in your reply and pass their answer on with the bot tool, action answer."
			: ''
	}`;
}
