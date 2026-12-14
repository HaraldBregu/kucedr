import type { Bot } from '@shared/bot';
import { savePick } from '../pick/save';

// Starts a new chat with the bot and returns its session id.
export async function startChat(bot: Bot): Promise<string> {
	const id = crypto.randomUUID();
	await window.bots.start(bot.id, id);
	if (bot.model) savePick(id, bot.model);
	window.dispatchEvent(new CustomEvent('kucedr:bot-chat', { detail: { botId: bot.id, sessionId: id } }));
	return id;
}
