import type { Bot } from './bot';
import { BOT_SPLITS } from './bot_splits';
import { botIds } from './bot_ids';

// The tools a bot has only when picked for it: what the main agent's media and application tools do, one function each.
export const BOT_TOOL_IDS = BOT_SPLITS.filter((split) => split.of === 'media' || split.of === 'application').map((split) => split.id);

// A bot saved before it had these tools keeps making media if its media tool was on.
export function botTools(bot: Pick<Bot, 'tools' | 'toolsOff'>): string[] {
	return botIds(bot.tools ?? (bot.toolsOff.includes('media') ? [] : ['media'])).filter((id) => BOT_TOOL_IDS.includes(id));
}
