import type { Bot } from './bot';
import { BOT_SPLITS } from './bot_splits';
import { botIds } from './bot_ids';

// What the app gives a bot by itself, so nobody picks it: memory, its own background tasks, and skills once some are picked.
const GIVEN = ['memory', 'setup', 'skill'];

// Every tool a bot can be given, one per function.
export const BOT_TOOL_IDS: readonly string[] = [
	...['read', 'write', 'patch', 'bash', 'subagent', 'search_web', 'fetch_web_page', 'knowledge'],
	...BOT_SPLITS.filter((split) => !GIVEN.includes(split.of)).map((split) => split.id),
];

// What a new bot starts with: files, commands, subagents, the other bots and terminals.
export const BOT_DEFAULT_TOOLS: readonly string[] = botIds(['read', 'write', 'edit', 'patch', 'bash', 'process', 'subagent', 'bot', 'terminal']).filter((id) => BOT_TOOL_IDS.includes(id));

// What every bot has whatever was picked for it: the other bots, to ask them and hand them work.
export const BOT_ALWAYS_TOOLS: readonly string[] = botIds(['bot']).filter((id) => BOT_TOOL_IDS.includes(id));

// The tools a bot has. One saved before they were listed names the ones switched off instead, and lists only media, application, terminal and channel functions.
export function botTools(bot: Pick<Bot, 'tools' | 'toolsOff'>): string[] {
	return [...new Set([...pickedTools(bot), ...BOT_ALWAYS_TOOLS])];
}

function pickedTools(bot: Pick<Bot, 'tools' | 'toolsOff'>): string[] {
	if (!bot.toolsOff) return bot.tools ? botIds(bot.tools).filter((id) => BOT_TOOL_IDS.includes(id)) : [...BOT_DEFAULT_TOOLS];
	const off = botIds(bot.toolsOff);
	const listed = botIds(bot.tools ?? (bot.toolsOff.includes('media') ? [] : ['media']));
	const picked = BOT_SPLITS.filter((split) => ['media', 'application', 'terminal', 'channels'].includes(split.of)).map((split) => split.id);
	return BOT_TOOL_IDS.filter((id) => (picked.includes(id) ? listed.includes(id) : !off.includes(id)));
}
