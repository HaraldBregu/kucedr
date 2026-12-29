import { randomUUID } from 'node:crypto';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { phrase } from '../phrase';
import { channelBot } from './bot';
import type { ChannelIo } from './receive';
import { channelRecord } from './record';

/** A message to an added channel goes straight to its bot, in the channel's chat with that bot, in the bot's workspace. */
export function talk(id: string, conversation: string, text: string, at: number, run: ChannelIo['run']): Promise<unknown> {
	const bot = channelBot(id);
	if (!bot) throw new Error(phrase('channelNoBot'));
	let session = '';
	channelRecord(id, (next) => {
		session = next.session ??= randomUUID();
		(next.chats ??= {})[session] = conversation;
	});
	return run(session, text, { workspace: bot.workspace ?? DEFAULT_WORKSPACE, at, bot: bot.id });
}
