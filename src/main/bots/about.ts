import type { Bot } from '../../shared/bot';

// A bot in one line for a prompt: its name, specialization, the coding agent it runs on, whether it is paused and the start of what it does.
export function about(bot: Bot, max: number): string {
	const text = bot.description.replace(/\s+/g, ' ').trim();
	return `${bot.name}${bot.detail ? ` (${bot.detail})` : ''}${bot.harness ? `, on the coding agent ${bot.harness.id}` : ''}${bot.paused ? ', paused by the user' : ''}: ${text.length > max ? `${text.slice(0, max)}…` : text || 'no description'}`;
}
