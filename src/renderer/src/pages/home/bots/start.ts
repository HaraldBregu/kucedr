import type { Bot } from '@shared/bot';
import type { TerminalProgram } from '@shared/terminal';
import { savePick } from '../pick/save';
import { APP_EVENTS } from '@/lib/events';

// Starts a new chat with the bot and returns its session id; with program, a terminal session running that coding agent's program.
export async function newChat(bot: Bot, program?: TerminalProgram): Promise<string> {
	const id = crypto.randomUUID();
	await window.bots.start(bot.id, id, program);
	if (bot.model) savePick(id, bot.model);
	window.dispatchEvent(new CustomEvent(APP_EVENTS.botChat, { detail: { botId: bot.id, sessionId: id } }));
	return id;
}
