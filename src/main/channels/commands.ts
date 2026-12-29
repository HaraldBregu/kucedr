import { phrase } from '../phrase';
import { channelRecord } from './record';

/** What a linked sender can send besides a message, for the chat app's menu. `/start` and `/link` work too but are not listed. An
 * added channel talks to a bot, which works in one workspace. */
export function channelCommands(id: string): { command: string; description: string }[] {
	const bot = Boolean(channelRecord(id).plugin);
	return [
		{ command: 'new', description: phrase(bot ? 'channelCommandNewBot' : 'channelCommandNew') },
		{ command: 'stop', description: phrase('channelCommandStop') },
		{ command: 'help', description: phrase(bot ? 'channelCommandHelpBot' : 'channelCommandHelp') },
	];
}
