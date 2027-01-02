import type { Bot } from './bot';
import { botIds } from './bot_ids';

// The skills a bot may load; undefined is every skill. One made before skills could be picked may have the skill tool switched off instead.
export function botSkills(bot: Pick<Bot, 'skills' | 'toolsOff'>): readonly string[] | undefined {
	return bot.skills ?? (botIds(bot.toolsOff).includes('skill_load') ? [] : undefined);
}
