import type { Bot } from '../../shared/bot';
import { listBots } from '../bots/list';
import { channelRecord } from './record';

/** The bot an added channel talks to; none for a chat app's first channel, which talks to the main agent, or once that bot is deleted. */
export function channelBot(id: string): Bot | undefined {
	const { bot } = channelRecord(id);
	return bot ? listBots().find((item) => item.id === bot) : undefined;
}
