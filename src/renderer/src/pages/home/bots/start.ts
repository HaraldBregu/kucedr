import type { Bot } from '@shared/bot';
import type { ChatProgram } from '@shared/terminal';
import { APP_EVENTS } from '@/lib/events';
import { keepUnsent } from './keep';

// Starts a new chat with the bot and returns its session id; with program, a terminal session running that coding agent's program
// or the user's shell; with harness, a chat that coding agent answers in place of the bot's model.
export async function newChat(bot: Pick<Bot, 'id'>, program?: ChatProgram, harness?: string): Promise<string> {
	const id = crypto.randomUUID();
	await window.bots.start(bot.id, id, program);
	if (harness) await window.agent.setSessionModel(id, { harness: { id: harness } });
	if (!program) keepUnsent(id, { bot: bot.id, ...(harness ? { harness: { id: harness } } : {}) });
	window.dispatchEvent(new CustomEvent(APP_EVENTS.botChat, { detail: { botId: bot.id, sessionId: id } }));
	return id;
}
