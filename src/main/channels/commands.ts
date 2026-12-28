import { phrase } from '../phrase';

/** What a linked sender can send besides a message, for the chat app's menu. `/start` and `/link` work too but are not listed. */
export function channelCommands(): { command: string; description: string }[] {
	return [
		{ command: 'new', description: phrase('channelCommandNew') },
		{ command: 'stop', description: phrase('channelCommandStop') },
		{ command: 'help', description: phrase('channelCommandHelp') },
	];
}
