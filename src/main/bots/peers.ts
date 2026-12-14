import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { workspaceBots } from './workspace';

// The other bots of a bot's workspace with what they do, for its prompt; empty when its bot delegation is off.
export function botPeers(bot: Bot): string {
	if (bot.toolsOff.includes('bot')) return '';
	const others = workspaceBots(bot.workspace ?? DEFAULT_WORKSPACE).filter((other) => other.id !== bot.id);
	if (!others.length) return '';
	return `\n\n## Other bots\nWhen part of the work fits one of these bots better, hand it over with the bot tool, action send, by name:\n${others
		.map((other) => `- ${other.name}: ${other.description || other.prompt.replace(/\s+/g, ' ').slice(0, 300) || 'no description'}`)
		.join('\n')}`;
}
