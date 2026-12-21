import type { AgentSessionSummary } from '@shared/agent_types';
import type { Bot } from '@shared/bot';

// How many sessions a bot has at work: its turn loops, or its chats that are queued or running when a loop has not started yet.
export function running(bot: Bot, chats: readonly AgentSessionSummary[]): number {
	const loops = bot.status ? (bot.status.count ?? 1) : 0;
	return Math.max(loops, chats.filter((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued').length);
}
