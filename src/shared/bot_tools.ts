import type { Bot } from './bot';

// The tools only a bot has, each doing one thing; the main agent does the same with its media and application tools.
export const BOT_TOOL_IDS = [
	'create_image',
	'create_video',
	'create_sound',
	'show_map',
	'script',
	'settings',
	'record_microphone',
	'record_camera',
	'record_screen',
] as const;

// What the main agent's media tool does, one kind per tool.
export const BOT_MEDIA_TOOL_IDS = ['create_image', 'create_video', 'create_sound'];

// A bot saved before it had these tools keeps making media if its media tool was on.
export function botTools(bot: Pick<Bot, 'tools' | 'toolsOff'>): readonly string[] {
	return bot.tools ?? (bot.toolsOff.includes('media') ? [] : BOT_MEDIA_TOOL_IDS);
}
