import { randomUUID } from 'node:crypto';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { phrase } from '../phrase';
import { channelBot } from './bot';
import type { ChannelIo } from './receive';
import { channelRecord } from './record';

/** A message to an added channel goes straight to its bot, in the channel's chat with that bot, in the bot's workspace. Nothing is
 * answered once the sender was unlinked or the chat changed meanwhile, as when another bot was picked. */
export async function talk(
	id: string,
	from: { sender: string; conversation: string },
	text: string,
	at: number | undefined,
	run: ChannelIo['run']
): Promise<unknown> {
	const bot = channelBot(id);
	if (!bot) throw new Error(phrase('channelNoBot'));
	let session = '';
	channelRecord(id, (next) => {
		session = next.session ??= randomUUID();
		(next.chats ??= {})[session] = from.conversation;
	});
	const reply = await run(session, text, { workspace: bot.workspace ?? DEFAULT_WORKSPACE, at, bot: bot.id });
	const { links, session: now } = channelRecord(id);
	return Object.hasOwn(links, from.sender) && now === session ? reply : undefined;
}
