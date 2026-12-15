import { BOT_MEDIA_TOOL_IDS } from './bot_tools';

// A bot saved before it had its own media tools asks first for each of them if it asked first for media.
export function botAsked(toolsAsk: readonly string[] = []): string[] {
	return [...new Set(toolsAsk.flatMap((id) => (id === 'media' ? BOT_MEDIA_TOOL_IDS : [id])))];
}
